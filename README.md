# 星轨实验室 · AstraLab 3.3

面向数据结构课程的实验教学辅助平台。教师发布任务、批阅报告，学生预约签到、回放算法步骤、返修报告和练习错题，管理员审核账号与管理备份。

## 在 Windows 上启动网页端

1. 安装 [Node.js 24](https://nodejs.org/) 并加入 PATH。在新终端运行 `node -v` 确认版本。
2. 双击「启动服务.cmd」，或在项目根目录运行 `node server/launch.cjs`。保留服务窗口。
3. 首次使用时打开 [管理员入口](http://127.0.0.1:38134/admin) 注册管理员。随后可在 [教师入口](http://127.0.0.1:38134/teacher) 提交申请，在 [学生入口](http://127.0.0.1:38134/student) 注册学生。
4. 结束时在服务窗口按 Ctrl+C。网页端数据保存在 `%LOCALAPPDATA%\AstraLab33`，同一 Windows 用户会复用已有数据库。

## 项目目录

- `server/` 包含本机网页、Node.js 服务和 SQLite 存储逻辑。
- `miniprogram/` 包含微信小程序和十项算法实验。
- `cloudfunctions/classroom/` 是小程序使用的云函数。
- `tools/` 提供网页构建和测试脚本。

微信端需自行配置 AppID、云环境和管理员身份，详见 [部署步骤](00-打开说明.txt)。请勿提交填入个人配置后的文件。微信端与网页端分别存储数据。局域网、备份及测试说明见 [使用手册](先读我.md)。

## 本地测试

```sh
node --test tools/accounts-test.cjs tools/upgrade-test.cjs
node tools/cloud-smoke.cjs
```
