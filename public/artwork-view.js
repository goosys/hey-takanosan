import {character} from './character.js';
// Decode offscreen; retain the previous portrait until the replacement is ready.
export function updatePortrait(container,expression){
 if(container.dataset.expression===expression)return;
 container.dataset.expression=expression;
 const template=document.createElement('template');template.innerHTML=character(expression,true);
 const image=template.content.firstElementChild;
 const previous=Array.from(container.children);
 container.append(image);
 const show=async()=>{
  try{await image.decode();}catch{if(!image.naturalWidth){image.remove();return;}}
  if(container.dataset.expression!==expression){image.remove();return;}
  requestAnimationFrame(()=>{image.classList.add('is-loaded');});
  setTimeout(()=>previous.forEach(node=>node.remove()),360);
 };
 void show();
}
export function revealThumbnails(container){
 for(const image of container.querySelectorAll('.character-thumbnail')){
  const reveal=async()=>{try{await image.decode();}catch{if(!image.naturalWidth)return;}image.classList.add('is-loaded');};
  void reveal();
 }
}
