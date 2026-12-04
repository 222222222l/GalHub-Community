import {createStudioAgent as create} from '../../extensions/studio-assistant/index.mjs';
export const createStudioAgent = options => create({...options,services:()=>import('../../server/studio-services.mjs')});
