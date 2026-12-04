// Chapters describe narrative units, independently from variables and asset folders.
export const CHAPTER_GUIDANCE='章节是完整叙事单元，不是世界线或单个镜头。先规划各章目标、冲突、转折和收束；通常每章 4–9 个镜头、尽量不超过 10 个。连续对话、同一冲突和选择及其直接结果必须在同章保持完整；时间跳跃、地点/任务阶段明显转换或局部冲突收束后才换章。不要机械每10镜切断，不为凑数量删减内容。scene.chapter 使用有意义的章名，同章各镜头复用该章名；章末设置 chapterEnd=true。大于10镜且尚未收束时先完成该叙事单元，在下一合理边界分章并说明原因。';
export function assignChapter(scene,frames){
  const previous=frames.at(-1)?.scene;
  if(!scene.chapter){
    const count=frames.reduceRight((acc,f)=>acc.open&&f.scene.chapter===previous?.chapter?{open:true,n:acc.n+1}:({...acc,open:false}),{open:true,n:0}).n;
    const boundary=!previous||previous.chapterEnd||previous.ending||(count>=9&&previous.location!==scene.location&&!previous.choices?.length);
    scene.chapter=boundary?scene.title:previous.chapter||frames[0]?.scene.title||scene.title;
  }
  return scene;
}
export function chapterSections(frames){
  const sections=[];for(const [index,frame] of frames.entries()){
    const name=frame.scene.chapter||sections.at(-1)?.name||frame.scene.title;
    if(!sections.length||sections.at(-1).name!==name||frames[index-1]?.scene.chapterEnd)sections.push({name,start:index,turnIds:[]});
    sections.at(-1).turnIds.push(frame.id);
  }
  return sections.map((c,index)=>({...c,index,count:c.turnIds.length,warning:c.turnIds.length>10?'超过 10 镜，请在叙事收束处拆章':''}));
}
