# PixelPixie · 像素精灵

从历史 SpriteKit Demo 重建的 6×6 连线冲分游戏。浏览器和微信小游戏共用玩法、绘制和输入控制。`0.5.0` 新增四档成长和数字徽标，教学页将原版动画和同色禁止示意图并排展示，原版动画末帧停留 1 秒。旧 iOS 工程未改动；音效沿用移植版合成音效，游戏不请求外部服务。

## 本地试玩

推荐直接打开 [浏览器试玩构建](dist/web/index.html)。也可用 Node.js 20 或以上从源码重新生成并启动：

```powershell
cd pixelpixie-game
npm.cmd ci
npm.cmd run dev
```

访问 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。修改源码后运行 `npm.cmd run build`，刷新页面。已有构建时只启动本地服务：`npm.cmd start`。

- 鼠标或触屏：拖动精灵，穿过相邻的更低档异属性精灵，松手提交。同档或同属性都不能吃，每条连线以起手档位为准。每局第一次有效吞吃后，自动高亮不再出现。
- 吞吃会加上目标的数字等级，例如 `2 + 1 = 3` 保持原形态，`3 + 1 = 4` 换形态。等级徽标为蓝 `1`、绿 `2–3`、紫 `4–7`、亮橙 `8`、金色 `9`。`8` 和 `9` 属于同一形态档；满级仍能吞吃合法目标，但不再升级。
- 开场自动播完，原画上移时首页按钮和标题淡入。每次点 `START GAME` 或 `PLAY AGAIN` 都会进入循环教学，点 `Acknowledged` 后才开始 30 秒倒计时。
- 首页 `RESTART` 清空当前客户端的最高分并重播开场，声音偏好保留。右上角喇叭切换声音，房子返回首页。
- 键盘：`Tab` 聚焦画布，方向键选格，`Enter` 确认／起手／提交，`Esc` 取消／暂停，`S` 切换声音，`Home` 返回首页，首页 `R` 重启。
- 吞吃移动每格 150 毫秒，第几次 Hit 就加几分，例如三连依次加 1、2、3 分。新精灵从上方落入空格并淡入；移动、换形态、补位及切到后台期间倒计时暂停。
- 每个目标被经过时才变球，播放三帧星星后消失。终点的星星播完后，若升档才会冒一次烟，新形态在烟雾中出现；同档升级不冒烟。

## 微信小游戏

把 **`dist/wechat`** 目录导入微信开发者工具的「小游戏」项目。目录里有原生入口 `game.js`、`game.json`、`project.config.json`、原画和本地音效。代码包已生成；配置里的 `touristappid` 是占位值，不能拿它上传。可按要求在导入时填入真实小游戏 AppID，或通过环境变量重新构建：

```powershell
$env:WX_APPID = '你的真实小游戏AppID'
npm.cmd run build
```

[微信小游戏上线清单与后续操作](../investigation/PixelPixie-WeChat-Launch-Checklist.md)

`npm.cmd run verify` 会重建两端并验证玩法规则、构建文件和模拟微信 API 环境下的对局。模拟测试不代替微信开发者工具和微信真机。

## 素材和像素文字

构建从同级的 `../PixelPixie-master/Objc/Resource` 和 `../PixelPixie-master/Pictures` 复制原 PNG 到两个产物，产物本身不依赖旁边的目录。现有界面使用从原 `Mouse.otf` 生成的英文和数字位图，不依赖设备字体。上一版的 [GNU Unifont 字形子集](assets/UNIFONT-LICENSE.txt) 保留，但全英文界面不加载它。

普通 `npm` 构建不需要 Python 或额外下载字体。对外发布前，请确认原画、原版名称／标志和 Mouse 字体的发行授权。

原始 Hit 素材位于 `../PixelPixie-master/Pictures`：保留原始 19 张 PNG，另外 16 张用原素材的字形拼成。游戏打包使用 `assets/hit-outlined` 的白描边版本。用 Pillow 运行 `python tools/make-hit-art.py` 可补生成缺图并刷新白描边素材，不会覆盖原图。
