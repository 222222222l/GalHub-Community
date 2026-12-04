"""Adapter regressions; real GPU acceptance is recorded separately."""
import importlib.util,json,sys,tempfile,types,unittest
from pathlib import Path
from unittest.mock import patch
try:import torch
except ImportError:raise unittest.SkipTest('Adapter tests require the ComfyUI Torch environment')
ROOT=Path(__file__).resolve().parents[1]
folder=types.ModuleType('folder_paths');folder.models_dir='/nonexistent'
mm=types.ModuleType('comfy.model_management');mm.soft_empty_cache=lambda:None;mm.unload_all_models=lambda:None
utils=types.ModuleType('comfy.utils');utils.ProgressBar=object
pkg=types.ModuleType('comfy');pkg.model_management=mm
spec=importlib.util.spec_from_file_location('_irodori_test_package',ROOT/'__init__.py',submodule_search_locations=[str(ROOT)])
module=importlib.util.module_from_spec(spec)
with patch.dict(sys.modules,{'folder_paths':folder,'comfy':pkg,'comfy.model_management':mm,'comfy.utils':utils,'_irodori_test_package':module}):
 spec.loader.exec_module(module)
 n=sys.modules['_irodori_test_package.nodes']
class AdapterTests(unittest.TestCase):
 def tearDown(self):n.clear_runtime()
 def test_quantized_loader_exits_comfy_inference_mode_and_cache_refreshes(self):
  observed=[]
  class Runtime:
   @classmethod
   def from_key(cls,key):observed.append(torch.is_inference_mode_enabled());return cls()
   def unload(self):pass
  handle={'key':{'checkpoint':'test'},'fingerprint':'a'}
  with patch.object(n,'runtime_api',return_value=(Runtime,lambda **kw:tuple(kw.items()),None,None,None)):
   with torch.inference_mode():
    first=n.get_runtime(handle);self.assertTrue(torch.is_inference_mode_enabled())
    self.assertIs(n.get_runtime(handle),first)
    handle['fingerprint']='b';self.assertIsNot(n.get_runtime(handle),first)
  self.assertEqual(observed,[False,False])
 def test_save_candidates_keep_lengths_and_dont_overwrite(self):
  import soundfile as sf
  with tempfile.TemporaryDirectory() as temp:
   folder.get_output_directory=lambda:temp
   folder.get_save_image_path=lambda prefix,output:(temp,'voice',1,'','voice')
   clips=[{'waveform':torch.full((1,1,4800),0.25),'sample_rate':48000},{'waveform':torch.full((1,1,9600),0.5),'sample_rate':48000}]
   with patch.object(n,'folder_paths',folder):
    first=n.IrodoriSaveWav().save(clips,['voice'],['PCM_16'],['{"text":"またね。"}'])
    second=n.IrodoriSaveWav().save(clips[:1],['voice'],['PCM_16'])
   self.assertEqual(len(first['ui']['audio']),2)
   self.assertEqual([sf.info(str(Path(temp)/a['filename'])).frames for a in first['ui']['audio']],[4800,9600])
   self.assertNotEqual(first['ui']['audio'][0]['filename'],second['ui']['audio'][0]['filename'])
   receipt=json.loads((Path(temp)/(first['ui']['audio'][0]['filename']+'.json')).read_text())
   self.assertEqual(receipt['generation'][0]['text'],'またね。')
   self.assertEqual(len(receipt['files'][0]['sha256']),64)
 def test_reference_audio_batch_preserves_order_and_sample_rate(self):
  import soundfile as sf
  with tempfile.TemporaryDirectory() as temp:
   ref={'request':{'no_ref':False},'clips':[{'waveform':torch.stack([torch.full((1,2400),0.25),torch.full((1,2400),0.5)]),'sample_rate':24000}]}
   opts=n.prepare_reference(ref,temp)
   self.assertFalse(opts['no_ref']);self.assertEqual(len(opts['ref_wavs']),2)
   for path,value in zip(opts['ref_wavs'],[0.25,0.5]):
    data,sr=sf.read(path);self.assertEqual(sr,24000);self.assertAlmostEqual(float(data.mean()),value)
if __name__=='__main__':unittest.main()
