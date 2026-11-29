import { expressions } from './mood.js';
export function character(expression = 'neutral', hero = false) {
  const entry=expressions.find(([id])=>id===expression)??expressions.find(([id])=>id==='neutral');
  const [id,label]=entry;
  return `<img class="${hero?'character-hero':'character-thumbnail'}" src="/images/hey-takanosan-${id}-${hero?'hero':'thumb'}-v2.webp" width="${hero?768:360}" height="${hero?1152:264}" alt="${label}のTakanoさん" draggable="false" decoding="async" ${hero?'fetchpriority="high"':''}>`;
}
