"""Submit an API workflow, wait for real completion and download output WAVs."""
import argparse,hashlib,json,time,urllib.request,urllib.parse,urllib.error
from pathlib import Path

def main():
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('workflow',type=Path)
 parser.add_argument('--url',default='http://127.0.0.1:8188')
 parser.add_argument('--output',type=Path,default=Path('irodori-test-output'))
 parser.add_argument('--timeout',type=float,default=900)
 args=parser.parse_args();args.output.mkdir(parents=True,exist_ok=True)
 op=urllib.request.build_opener(urllib.request.ProxyHandler({}));base=args.url.rstrip('/')
 def request(path,body=None):
  req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),headers={'Content-Type':'application/json'})
  try:
   with op.open(req,timeout=30) as response:return json.load(response)
  except urllib.error.HTTPError as error:raise RuntimeError(error.read().decode()) from error
 graph=json.loads(args.workflow.read_text());job=request('/prompt',{'prompt':graph,'client_id':'irodori-node-test'})
 pid=job['prompt_id'];print('Prompt:',pid,flush=True)
 (args.output/(pid+'.prompt.json')).write_text(json.dumps(graph,ensure_ascii=False,indent=2))
 deadline=time.monotonic()+args.timeout
 while time.monotonic()<deadline:
  history=request('/history/'+pid)
  if pid in history:break
  time.sleep(1)
 else:raise TimeoutError('Generation still pending: '+pid)
 result=history[pid];(args.output/(pid+'.history.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2))
 if result['status']['status_str']!='success':raise RuntimeError('Generation failed. See saved history: '+pid)
 files=[]
 for output in result.get('outputs',{}).values():
  for audio in output.get('audio',[]):
   query=urllib.parse.urlencode({k:audio[k] for k in ('filename','subfolder','type') if k in audio})
   with op.open(base+'/view?'+query,timeout=60) as response:data=response.read()
   filename=Path(audio['filename']).name;path=args.output/filename;path.write_bytes(data)
   files.append({'filename':filename,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)})
   print('Saved:',path,flush=True)
 if not files:raise RuntimeError('Workflow completed without audio outputs')
 (args.output/(pid+'.files.json')).write_text(json.dumps(files,indent=2))
if __name__=='__main__':main()
