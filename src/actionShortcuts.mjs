import {tasks} from './edgeTasks.mjs';

// Persist a reference to an offered action, never a command line or a mutable app title.
export function decodeAction(id){
  if(typeof id!=='string'||!id.startsWith('action:'))return null;
  const match=/^action:(settings|[a-f0-9]{16}):([a-zA-Z]+)$/.exec(id);
  return match&&Object.hasOwn(tasks,match[2])?{owner:match[1],key:match[2]}:null;
}

export function actionTiles(apps){
  const result=[];
  for(const app of apps)for(const key of app.actions||[]){
    const id='action:'+app.id+':'+key;
    if(decodeAction(id))result.push({
      id,name:tasks[key][0],command:key,owner:app.id,ownerName:app.name,ownerIcon:app.icon
    });
  }
  return result;
}
