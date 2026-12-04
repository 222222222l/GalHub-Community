import ast,hashlib,importlib.util,json,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('irodori_node_spec',ROOT/'spec.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class ContractTests(unittest.TestCase):
 def test_every_official_cli_flag_is_mapped(self):
  tree=ast.parse((ROOT/'vendor/official_infer.py').read_text());fields=set()
  for call in ast.walk(tree):
   if isinstance(call,ast.Call) and isinstance(call.func,ast.Attribute) and call.func.attr=='add_argument' and call.args and isinstance(call.args[0],ast.Constant):
    flag=call.args[0].value
    if isinstance(flag,str) and flag.startswith('--'):fields.add(flag[2:].replace('-','_'))
  self.assertEqual(len(fields),54);self.assertEqual(fields,set(m.PARAMETERS))
  exposed=set(m.RUNTIME_FIELDS+m.BASIC_FIELDS+m.REFERENCE_FIELDS+m.EXTERNAL_FIELDS+m.ADVANCED_FIELDS+('text','caption','seed'))
  self.assertEqual(fields,exposed)
 def test_vendor_matches_fixed_official_revision(self):
  manifest=json.loads((ROOT/'upstream.lock.json').read_text())
  for path,digest in manifest['files'].items():self.assertEqual(hashlib.sha256((ROOT/'vendor'/path).read_bytes()).hexdigest(),digest,path)
 def test_optional_numbers_preserve_disabled_and_zero(self):
  for value in ['none','null','off','disabled','',None]:self.assertIsNone(m.coerce('ref_normalize_db',value))
  self.assertEqual(m.coerce('max_ref_seconds','0'),0);self.assertIsNone(m.coerce('max_ref_seconds','none'))
  self.assertEqual(m.coerce('num_steps','40'),40)
  for value in ['nan','inf','-inf']:
   with self.assertRaises(ValueError):m.coerce('cfg_scale_text',value)
 def test_multiple_reference_order_and_paths_with_spaces(self):
  self.assertEqual(m.path_list('voice one.wav\nvoice two.wav'),['voice one.wav','voice two.wav'])
  self.assertEqual(m.path_list('["two.wav", "one.wav"]'),['two.wav','one.wav'])
  self.assertEqual(m.reference_options('ref_wavs',{'ref_wavs':'a.wav\nb.wav','ref_embed':'unused'}),{'no_ref':False,'ref_wavs':['a.wav','b.wav']})
  self.assertEqual(m.reference_options('none',{}),{'no_ref':True})
  for bad in ['[]','[4]','[null]']:
   with self.assertRaises(ValueError):m.path_list(bad)
  with self.assertRaises(ValueError):m.reference_options('ref_embed',{})
 def test_advanced_fields_and_boolean_types_are_checked(self):
  self.assertEqual(m.parse_options({'cfg_scale':'2','rescale_k':'none','speaker_kv_scale':'1.5'}),{'cfg_scale':2.0,'rescale_k':None,'speaker_kv_scale':1.5})
  with self.assertRaises(ValueError):m.parse_options({'made_up':True})
  with self.assertRaises(ValueError):m.coerce('context_kv_cache','false')
  self.assertEqual(m.coerce('context_kv_cache',False),False)
 def test_downloads_have_pinned_revision_size_and_hash(self):
  entries=json.loads((ROOT/'models.lock.json').read_text())['files'];self.assertTrue(any(e['path']=='model.safetensors' for e in entries));self.assertTrue(any(e['path']=='weights.pth' for e in entries))
  for e in entries:self.assertEqual(len(e['sha256']),64);self.assertEqual(len(e['revision']),40);self.assertGreater(e['bytes'],0);self.assertNotIn('..',Path(e['destination']).parts)
if __name__=='__main__':unittest.main()
