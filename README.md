# 金院图志 · 哈尔滨金融学院

可离线打开的 Three.js 校园探索页：3D 鸟瞰、校园地图、步行漫游共用一份校园点位资料。构建后入口为 `index.html`，双击即可运行；运行时没有外部网络依赖。

## 本地构建

当前工作目录预装 Python 3 和 Node.js，无 npm 安装步骤：

```powershell
python build.py
node tests/check.mjs
```

## 在线访问

项目为纯静态页面，可直接由 GitHub Pages 托管。发布入口为仓库根目录的 `index.html`，无需 Node 服务或运行时外部资源。

仓库保留内嵌的 Three.js MIT 构建及八张校园实拍数据，因此 `index.html` 在 3.8 MB 左右。授权与影像来源可在帮助面板及 [开源参考记录](docs/开源参考与改造记录.md) 查看。

## 目录

- `src/campus.js`：共享点位、建筑轮廓、区块和示意坐标。
- `src/scene.js`：Three.js 建筑、景观、光照和相机交互。
- `src/app.js`：搜索、筛选、地图联动、漫游和图库。
- `src/atlas.css` / `src/shell.html`：视觉与页面结构。
- `tests/check.mjs`：点位数量、轮廓重叠、数据边界及离线依赖检查。

## 精度声明

地图和场景是概念示意，不是校方数字孪生或测绘底图。个别建筑名称有公开来源，不代表位置、尺寸、层数、入口方向和造型已逐栋核验。请勿据此进行校内实地导航。高精度还原需要校方 CAD/BIM 或经授权的测绘总图及逐栋影像。
