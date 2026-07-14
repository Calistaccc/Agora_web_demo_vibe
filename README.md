# Agora 1 对 1 Web 通话 Demo

一个最小化的 Agora Web SDK 1 对 1 实时音视频通话示例，包含静态前端和本地 RTC token server。

## 本地运行

1. 安装依赖：

   ```sh
   npm install
   ```

2. 创建本地环境变量文件：

   ```sh
   cp .env.example .env
   ```

3. 在 `.env` 中填写 Agora App Certificate。

4. 启动服务：

   ```sh
   npm start
   ```

5. 打开 `http://localhost:5173`。

## 测试方式

- 两台设备使用相同频道名。
- 如果使用“临时 Token”输入框，Token 的频道名和 UID 必须与页面输入一致。
- 如果不填写临时 Token，页面会请求本地 `/rtc-token` 接口签发 token。

## 安全说明

- `AGORA_APP_CERTIFICATE` 只能放在服务端环境变量或本地 `.env` 中。
- 不要把 `.env`、App Certificate 或临时 token 提交到 GitHub。
