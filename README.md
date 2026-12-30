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

- `src/osm-data.js`：OpenStreetMap 校区边界、建筑轮廓、场地和路径的本地派生数据。
- `src/campus.js`：OSM 要素目录，以及尚未绑定位置的公开校名目录。
- `src/scene.js`：按真实 OSM footprint 绘制的 Three.js 体量、照片启发立面细节、运动场标线、光照和相机交互。
- `src/app.js`：搜索、筛选、地图联动、漫游和图库。
- `src/atlas.css` / `src/shell.html`：视觉与页面结构。
- `tests/check.mjs`：点位数量、轮廓重叠、数据边界及离线依赖检查。

## 精度声明

校区边界、23 个建筑 footprint、8 个场地和 31 条路径来自 OpenStreetMap way `705295154` 及其公开 bbox 数据；数据已转换为本地米制坐标并内嵌，运行时不请求网络。OSM 没有为这些建筑提供逐栋名称或楼层，因此 3D 楼体高度使用照片参考后的比例化示意值，立面细节参考本校公开校园风光中的白灰墙面、蓝灰玻璃、窗格、入口雨棚和运动场标线。目录中的图书馆、食堂、宿舍等名称没有擅自绑定到具体轮廓；照片不是逐栋贴图，也不是校方数字孪生或测绘成果，请勿据此进行校内实地导航。

OSM 数据遵循 ODbL 1.0，归属为 `© OpenStreetMap contributors`；数据源链接与归属信息也显示在页面地图和帮助面板中。高精度还原仍需要校方 CAD/BIM、经授权的测绘总图、逐栋影像及名称对应表。

照片参考来源：哈尔滨金融学院[校园风采](https://zs.hrbfu.edu.cn/xyfc.htm)；页面中内嵌的 8 张实拍图沿用此前的[中国高校之窗图集](https://www.gx211.cn/news/20240306/n17096892176293.html)，仅用于图库展示与视觉参考，版权归原权利人。
