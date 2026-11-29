"""Derive compact deployment assets; retain all original/generated PNGs in assets/."""
from pathlib import Path
import subprocess,json
root=Path(__file__).resolve().parent.parent
source=root/'assets/hey-takanosan-generated-v2'
out=root/'public/images'
manifest={}
for image in sorted(source.glob('*.png')):
 name=image.stem
 hero=out/(name+'-hero-v2.webp')
 thumb=out/(name+'-thumb-v2.webp')
 subprocess.run(['magick',str(image),'-resize','768x1152','-strip','-quality','78',str(hero)],check=True)
 subprocess.run(['magick',str(image),'-crop','600x440+280+360','+repage','-resize','360x264','-strip','-quality','80',str(thumb)],check=True)
 assert hero.stat().st_size<200_000,(hero,hero.stat().st_size)
 assert thumb.stat().st_size<30_000,(thumb,thumb.stat().st_size)
 manifest[name]={'heroBytes':hero.stat().st_size,'thumbnailBytes':thumb.stat().st_size}
(root/'assets/hey-takanosan-generated-v2/manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps(manifest,indent=2))
