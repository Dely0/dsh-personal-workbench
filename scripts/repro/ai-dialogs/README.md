# AI 弹窗回归

在仓库根目录执行以下命令。需要本机 Edge、Chrome 或 Chromium。

```powershell
pnpm build
node scripts/repro/ai-dialogs/verify.mjs
```

脚本会编译真实弹窗组件，在独立浏览器中连接临时本机 HTTP 服务。
附件提取使用真实服务端路由，DSH 会话与模型接口使用内存替身。
测试内容包括附件读取和发送、模型思考强度、取消清理、键盘焦点、明暗主题和窄屏布局。
截图与结果保存在 `_local-build/ai-dialogs/`。

此测试不会连接已运行的 DSH、调用模型、读取账户凭据或创建真实任务。
DSH 桌面端的宿主集成仍需单独验证。
