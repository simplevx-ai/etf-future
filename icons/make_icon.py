# 아이콘: 남색 바탕 + 민트 서버 랙(데이터센터) + 위로 크는 노란 화살표
from PIL import Image, ImageDraw
import os
def make(size, pad):
    s = size; im = Image.new('RGBA', (s, s), (20, 33, 61, 255)); d = ImageDraw.Draw(im)
    u = (s - 2 * pad) / 100.0
    X = lambda v: pad + v * u
    w = max(1, int(2 * u))
    for i in range(3):  # 서버 랙 3칸
        y = 22 + i * 24
        d.rounded_rectangle([X(8), X(y), X(58), X(y + 19)], radius=w * 2, fill=(46, 196, 182))
        d.ellipse([X(14), X(y + 7), X(19), X(y + 12)], fill=(20, 33, 61))
        d.rectangle([X(26), X(y + 8), X(50), X(y + 11)], fill=(20, 33, 61))
    d.line([X(64), X(86), X(78), X(60), X(86), X(70), X(96), X(30)], fill=(244, 196, 48), width=int(6 * u), joint='curve')
    d.polygon([X(96), X(22), X(100), X(40), X(86), X(34)], fill=(244, 196, 48))
    return im
here = os.path.dirname(os.path.abspath(__file__))
make(192, 18).save(os.path.join(here, 'icon-192.png'))
make(512, 48).save(os.path.join(here, 'icon-512.png'))
make(512, 100).save(os.path.join(here, 'icon-maskable-512.png'))
print('ok')
