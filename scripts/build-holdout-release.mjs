import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {assetLibrary} from '../server/assets.mjs';
import {configureGameUI, configureMechanics, createProject, forkSession, writeSceneSequence} from '../server/engine.mjs';
import {publishHtml, releaseSnapshot, writeRelease} from './gameplay-release.mjs';
import {registerLibraryAsset} from '../server/library.mjs';
import {createPlugins} from '../server/plugins.mjs';
import {exportProjectPackage, inspectProjectPackage} from '../server/project-package.mjs';
import {Store} from '../server/store.mjs';
import {hash} from '../server/util.mjs';

const title = '岚口值夜';
const pluginId = 'turn-holdout';
const capabilityId = 'gameplay.holdout';
const gameplayVersion = '1.0.0';
const line = (speaker, text) => ({speaker, text});
const opening = [
  {
    title: '两盏灯',
    location: '岚口 · 岗亭',
    lines: [
      line('narrator', '岚口有两盏灯。一盏照路，一盏朝村里亮着，告诉他们山口还有人守。'),
      line('zhou', '最后一车坐的是南坡的住户。等车尾的灯过了石桥，我们就撤。'),
      line('yuan', '也得等巡队接班。听见钟响，再把这盏灯交出去。'),
      line('narrator', '雾里有人碰响了石栏。舟把热水壶搁回窗台，跟着鸢走出岗亭。'),
    ],
  },
  {
    title: '路障前',
    location: '岚口 · 山道',
    lines: [
      line('yuan', '前面有两个人。撑到巡队敲钟。路要是断了，就带车上的人走水渠。'),
      line('narrator', '车灯从弯道上晃过来。路障前，两道影子同时逼近。'),
    ],
  },
];

const conclusions = {
  victory: {
    ending: '一路放行',
    location: '岚口 · 石桥',
    lines: [
      line('narrator', '前锋和后卫退下坡去。鸢把灯挪到路边，最后一辆车终于开过石桥。'),
      line('zhou', '他们在车窗上写了个「到」。你看，最小的那个还在挥手。'),
      line('narrator', '车灯消失后，舟才想起窗台上的热水壶。水还温着，他给鸢倒了半杯。'),
    ],
  },
  held: {
    ending: '接防钟声',
    location: '岚口 · 路障',
    lines: [
      line('narrator', '第三阵冲撞过去，山背后响起铜钟。巡队赶到了，车尾的灯仍停在弯道上。'),
      line('yuan', '你们守这里。舟，提灯到桥头去，给司机照着路。'),
      line('narrator', '巡队接下岗灯。舟沿着车窗一个个数过去，直到最后一扇车窗平安过桥。'),
    ],
  },
  defeat: {
    ending: '从水渠撤离',
    location: '岚口 · 桥下',
    lines: [
      line('narrator', '路障被撞开。鸢和舟倒在石栏旁，最后一辆车停在弯道里。'),
      line('narrator', '司机熄了车灯。大伙把伤员扶进水渠，又回头接走了车上熟睡的孩子。'),
      line('narrator', '医生赶到桥下时，村民已经点完名。山道上那两盏灯，一整夜都没有再亮。'),
    ],
  },
};

function titleElement(id, label, action, x, y, width, height, typography) {
  return {id, label, action, kind:action?'button':'text', x, y, width, height, typography, z:1, opacity:1, visible:true};
}

async function authorProject(store, cover) {
  const digest = hash(cover);
  const filename = digest+'.jpg';
  const asset = {
    filename, hash:digest, mime:'image/jpeg', bytes:cover.length, source:'upload', url:'/assets/'+filename,
  };
  await writeFile(join(store.root, 'assets', filename), cover);
  const project = await createProject(store, {
    title,
    premise: '山雾封住岚口。夜班守卫鸢和舟守着最后一辆撤离车的过桥路。',
    style: '以灯、钟声和山雾写一个守夜故事。',
    characters: [
      {id:'yuan', name:'鸢', description:'先一步走向山雾的夜班守卫。', color:'#ddb87a'},
      {id:'zhou', name:'舟', description:'记得每位乘客的脸，也记得给同伴留热水。', color:'#9ac6c5'},
    ],
  });
  const {id:projectId, sessions:[{id:mainSession}]} = project;
  const library = await store.transaction(projectId, project.revision, draft =>
    registerLibraryAsset(draft, 'background', asset, {name:'岚口夜景'}));
  const catalog = (await assetLibrary(store)).items;
  const ui = await configureGameUI(store, projectId, {
    revision: library.project.revision,
    config: {
      designPresetId:'analog-mystery',
      title:{text:title, subtitle:'最后一班车还没过桥', background:asset.filename},
      theme:{panel:'#111c27', text:'#fff1d7', accent:'#e0b874', button:'#202d38', radius:4},
      screens:{
        title:{elements:[
          titleElement('design-title', title, null, 7, 19, 43, 19, {fontSize:84, fontWeight:700, fontFamily:'serif', align:'left'}),
          titleElement('design-subtitle', '最后一班车还没过桥', null, 7, 40, 41, 7, {fontSize:23, align:'left'}),
          titleElement('new', '接班', 'new', 7, 51, 17, 8, {fontSize:22, fontWeight:700}),
          titleElement('continue', '继续', 'continue', 25, 51, 11, 8, {fontSize:18}),
          titleElement('load', '读档', 'load', 37, 51, 11, 8, {fontSize:18}),
        ]},
        ingame:{elements:[]},
      },
    },
    dialogueStyle:{
      dialogueOpacity:0.94,
      backgroundColor:'#111c27',
      typography:{fontSize:25, speakerSize:18, color:'#fff1d7', speakerColor:'#e0b874', lineHeight:1.6},
    },
  }, catalog);
  const defaults = {chapter:'岚口值夜', background:asset.filename, cast:[]};
  const intro = await writeSceneSequence(store, projectId, {
    operation:'append', revision:ui.revision, sessionId:mainSession, defaults, shots:opening,
  }, catalog);
  const exits = [];
  let revision = intro.revision;
  for (const [outcome, conclusion] of Object.entries(conclusions)) {
    const fork = await forkSession(store, projectId, {revision, sessionId:mainSession, index:-1, name:conclusion.ending});
    const sessionId = fork.sessions.at(-1).id;
    const final = await writeSceneSequence(store, projectId, {
      operation:'append', revision:fork.revision, sessionId, defaults,
      shots:[{...conclusion, title:conclusion.ending, chapterEnd:true}],
    }, catalog);
    exits.push({outcome, target:{sessionId, turnId:final.shots[0].turnId}});
    revision = final.revision;
  }
  const capability = store.plugins.gameplayCapabilities().find(entry =>
    entry.pluginId===pluginId && entry.id===capabilityId && entry.version===gameplayVersion);
  await configureMechanics(store, projectId, {
    revision,
    config: {
      enabled:true, stats:[], changes:[], triggers:[],
      modules:[{
        id:'checkpoint', pluginId, version:capability.version, capabilityId, sessionId:mainSession,
        turnId:intro.shots.at(-1).turnId,
        params:Object.fromEntries(capability.gameplay.parameters.map(parameter => [parameter.id, parameter.default])),
        exits,
      }],
    },
  });
  return store.get('projects', projectId);
}

async function build(outputDir) {
  const cover = await readFile(new URL('../examples/holdout-release/pass.jpg', import.meta.url));
  if (cover[0]!==0xff || cover[1]!==0xd8) throw new Error('岚口值夜 cover must be a JPEG.');
  const temp = await mkdtemp(join(tmpdir(), 'galhub-holdout-release-'));
  try {
    const store = new Store(temp);
    await store.init();
    store.plugins = await createPlugins(store);
    await store.plugins.change(pluginId, true);
    const project = releaseSnapshot(await authorProject(store, cover), 'galhub-example-lan-kou-zhi-ye');
    await store.put('projects', project);
    const packet = await exportProjectPackage(store, project);
    await inspectProjectPackage(store, packet);
    const html = await publishHtml(store, project);
    await writeRelease(outputDir, 'holdout-release', packet, html);
  } finally {
    await rm(temp, {recursive:true, force:true});
  }
}

const usage = 'Usage: node scripts/build-holdout-release.mjs --output <new-or-empty-directory>';
const {values} = parseArgs({options:{output:{type:'string'}, help:{type:'boolean', short:'h'}}});
if (values.help) console.log(usage);
else if (!values.output?.trim()) {
  console.error(usage);
  process.exitCode = 1;
} else {
  try {
    await build(resolve(values.output));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
