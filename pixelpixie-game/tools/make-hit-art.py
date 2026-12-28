"""Complete the original HIT labels and generate white-outlined game assets."""

from pathlib import Path

from PIL import Image, ImageFilter


game = Path(__file__).resolve().parents[1]
pictures = game.parent / "PixelPixie-master" / "Pictures"
outlined = game / "assets" / "hit-outlined"


def extract(number, region):
    with Image.open(pictures / f"hit_{number:02}.png") as source:
        image = source.convert("RGBA").crop(region)
    return image.crop(image.getchannel("A").getbbox())


prefix = extract(21, (60, 92, 112, 112))
digits = [extract(20, (132, 92, 148, 112))]
digits += [extract(n, (120, 92, 140, 112)) for n in range(1, 10)]

for n in range(1, 36):
    output = pictures / f"hit_{n:02}.png"
    if output.exists():
        continue
    glyphs = [prefix, *(digits[int(char)] for char in str(n))]
    width = sum(glyph.width for glyph in glyphs) + 4 * (len(glyphs) - 1)
    result = Image.new("RGBA", (200, 200), (255, 255, 255, 0))
    x = (200 - width) // 8 * 4
    for glyph in glyphs:
        result.paste(glyph, (x, 92))
        x += glyph.width + 4
    result.save(output, optimize=True)
    print(output.name)

outlined.mkdir(parents=True, exist_ok=True)
for n in range(1, 36):
    name = f"hit_{n:02}.png"
    with Image.open(pictures / name) as source:
        image = source.convert("RGBA")
    outline = Image.new("RGBA", image.size, "white")
    outline.putalpha(image.getchannel("A").filter(ImageFilter.MaxFilter(7)))
    Image.alpha_composite(outline, image).save(outlined / name, optimize=True)
