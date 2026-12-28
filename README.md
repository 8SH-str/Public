# OrbitForge

> **项目已迁移到 [OrbitForge-Blender](https://github.com/8SH-str/OrbitForge-Blender)**。本分支保留早期版本。请前往新仓库查看 [Blender 批量渲染与转台动画教程](https://github.com/8SH-str/OrbitForge-Blender#readme)、[下载最新版](https://github.com/8SH-str/OrbitForge-Blender/releases/latest) 或 [反馈问题](https://github.com/8SH-str/OrbitForge-Blender/issues)。
>
> OrbitForge has moved. Visit the [Blender turntable renderer](https://github.com/8SH-str/OrbitForge-Blender/blob/main/README.en.md) for the English guide, current releases and support.

**把静态 3D 模型批量渲染成循环展示视频。** 用 Blender 自带的 Python 和 Cycles 自动取景、布光、旋转、编码。可以留下一份可编辑的工程，改灯光或材质后继续渲染。

**Turn static 3D models into looping product videos.** Blender handles framing, lighting, animation and H.264 encoding in one background process. No add-ons or external Python packages required.

![OrbitForge procedural ribbon turning under studio lights](preview.gif)

[完整 720p 示例视频 / Full MP4](ribbon.mp4) · [下载这个分支 / Download ZIP](https://github.com/8SH-str/Public/archive/refs/heads/orbitforge.zip) · [English quick start](#english-quick-start)

## Windows 快速开始

1. 安装或解压 Blender 4.3.2。下载本分支的 ZIP，解压到可写的目录。
2. 双击 **Render.cmd**。如果没有自动找到 Blender，请在弹窗里选中 `blender.exe`。第一次渲染可能需要等待 GPU 内核加载。
3. 打开 `renders`，查看 `ribbon.mp4` 和 `ribbon.blend`。也可以把一个或多个模型文件拖到 **Render.cmd** 上，每个模型单独输出一套文件。

脚本自带的示例用 72 个圆角环组成半扭转结构。转台在第 1 帧和第 145 帧之间匀速旋转一圈，默认只输出前 144 帧，循环播放时不会在起点多停一帧。

## 常用操作

在解压目录中打开终端。下列命令假定可以直接运行 `blender`。Windows 用户也可以把 `blender` 到 `--` 这段替换成 `.\Render.cmd`，启动器会自动添加 `--blend`。

**先检查构图**，输出一张浅色背景的 PNG。

```sh
blender -b --factory-startup --python-exit-code 1 -P orbitforge.py -- --still --theme porcelain --size 800x800 --out proof
```

**为两个模型生成竖屏短视频**，每条 8 秒，保留工程。

```sh
blender -b --factory-startup --python-exit-code 1 -P orbitforge.py -- "chair.glb" "vase.obj" --size 1080x1920 --seconds 8 --fps 30 --blend --out vertical
```

**给 STL 模型统一上色**，从较高角度反向旋转。

```sh
blender -b --factory-startup --python-exit-code 1 -P orbitforge.py -- sample.stl --theme ink --clay --elevation 45 --reverse
```

| 参数 / Option | 默认 / Default | 用途 / Purpose |
| --- | --- | --- |
| 模型路径 / Paths | 内置示例 | GLB、glTF、OBJ、STL。批量输入文件名需不同，保留配套贴图和材质文件 |
| `--size` | 1280x720 | 宽和高都用 64 至 8192 范围内的偶数。极端尺寸需考虑编码器及显存限制 |
| `--seconds`, `--fps` | 6, 24 | 时长乘帧率后四舍至最接近的整数帧，至少两帧 |
| `--theme` | midnight | midnight 深蓝、porcelain 暖白、ink 紫色 |
| `--clay` | 关闭 | 用主题材质替换导入材质，仅影响当前渲染场景 |
| `--samples` | 12 | 提高采样数可减少噪点，示例 MP4 使用 16 |
| `--elevation` | 27 | 相机俯角，范围 0 至 89 度 |
| `--reverse` | 关闭 | 反转旋转方向 |
| `--device` | auto | 优先尝试可用的 GPU。遇到驱动或显存问题请用 `--device cpu` |
| `--still` | 关闭 | 仅渲染首帧 PNG |
| `--blend` | 命令行关闭，启动器开启 | 另存可编辑的动画工程 |
| `--out` | renders | 指定输出目录 |
| `--overwrite` | 关闭 | 允许覆盖同名输出。默认遇到冲突停止，先前完成的文件保留 |

## English quick start

Tested on Windows with Blender **4.3.2**. Download the branch ZIP above. Double-click `Render.cmd` for the built-in scene or drop static models onto it. Select your Blender executable when prompted, or set `BLENDER_EXE` to its full path. For a terminal demo, run from the project directory with Blender on PATH:

```sh
blender -b --factory-startup --python-exit-code 1 -P orbitforge.py -- --blend --samples 16
```

Find the silent MP4 and editable scene in `renders/`. Supply one or more GLB, glTF, OBJ or STL paths after the separator to render your assets. Use `--still` for PNG proofs, `--size 1080x1920` for portrait, or `--device cpu` if GPU rendering fails. Choose a new output folder with `--out` for each variation. Existing outputs are protected unless you pass `--overwrite`.

## 范围与测试 / Scope and tests

面向静态网格。请使用可信模型，保留外部资源的相对位置。脚本隐藏模型自带的灯和相机、清除对象动画，并按网格包围盒取景。骨骼动作、形态键、实例和程序化变形可能导致取景偏差。未验证 Blender 5.x。

Designed for static meshes. Keep textures and sidecar files alongside trusted inputs. Imported cameras and lights are hidden, and object animation is cleared. Framing uses mesh bounds, so rigs, instances and deformation can produce unexpected results. Blender 5.x is untested.

Run `python -m unittest -v` with Python 3.10+ for argument tests. Set `BLENDER_EXE` to include the integration test. It generates four model formats locally, renders portrait stills and a short movie, checks overwrite protection, and reopens the saved scene to verify frame timing.

## License

OrbitForge is licensed under [GPL-3.0-or-later](LICENSE). The ribbon example is generated entirely by the included script.
