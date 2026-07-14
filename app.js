const APP_ID = "3655007bfa86465f881a3f8dd1a7c647";

const client =
  typeof AgoraRTC === "undefined"
    ? null
    : AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });

const state = {
  joined: false,
  joining: false,
  uid: null,
  localAudioTrack: null,
  localVideoTrack: null,
  remoteUsers: new Map(),
  micEnabled: true,
  cameraEnabled: true,
};

const els = {
  form: document.querySelector("#joinForm"),
  channelInput: document.querySelector("#channelInput"),
  uidInput: document.querySelector("#uidInput"),
  tokenInput: document.querySelector("#tokenInput"),
  joinButton: document.querySelector("#joinButton"),
  leaveButton: document.querySelector("#leaveButton"),
  micButton: document.querySelector("#micButton"),
  cameraButton: document.querySelector("#cameraButton"),
  localPlayer: document.querySelector("#localPlayer"),
  remotePlayer: document.querySelector("#remotePlayer"),
  localUid: document.querySelector("#localUid"),
  remoteUid: document.querySelector("#remoteUid"),
  message: document.querySelector("#message"),
  connectionState: document.querySelector("#connectionState"),
};

if (client) {
  client.on("user-published", async (user, mediaType) => {
    try {
      await client.subscribe(user, mediaType);
      state.remoteUsers.set(String(user.uid), user);

      if (mediaType === "video") {
        renderRemoteVideo(user);
      }

      if (mediaType === "audio") {
        user.audioTrack.play();
      }

      setMessage(`远端用户 ${user.uid} 已加入`);
    } catch (error) {
      setMessage(formatAgoraError(error), true);
    }
  });

  client.on("user-unpublished", (user, mediaType) => {
    if (mediaType === "video") {
      clearRemoteVideo(user.uid);
    }
  });

  client.on("user-left", (user) => {
    state.remoteUsers.delete(String(user.uid));
    clearRemoteVideo(user.uid);
    setMessage(`远端用户 ${user.uid} 已离开`);
  });
}

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  await joinCall();
});

els.leaveButton.addEventListener("click", async () => {
  await leaveCall();
});

els.micButton.addEventListener("click", async () => {
  if (!state.localAudioTrack) return;

  state.micEnabled = !state.micEnabled;
  await state.localAudioTrack.setEnabled(state.micEnabled);
  updateMediaButtons();
});

els.cameraButton.addEventListener("click", async () => {
  if (!state.localVideoTrack) return;

  state.cameraEnabled = !state.cameraEnabled;
  await state.localVideoTrack.setEnabled(state.cameraEnabled);
  updateMediaButtons();
});

window.addEventListener("beforeunload", () => {
  closeLocalTracks();
});

async function joinCall() {
  if (!client) {
    setMessage("Agora Web SDK 加载失败，请检查网络或 CDN 访问", true);
    return;
  }

  if (state.joined || state.joining) return;

  const channel = els.channelInput.value.trim();
  const requestedUid = els.uidInput.value.trim();
  const manualToken = els.tokenInput.value.trim();

  if (!channel) {
    setMessage("请先填写频道名", true);
    els.channelInput.focus();
    return;
  }

  state.joining = true;
  updateUi();
  setMessage("正在加入频道...");

  try {
    const uid = requestedUid ? Number(requestedUid) : createUid();

    if (!Number.isSafeInteger(uid) || uid <= 0) {
      throw new Error("UID 必须是正整数");
    }

    const tokenPayload = manualToken
      ? { appId: APP_ID, token: manualToken }
      : await fetchRtcToken(channel, uid);

    state.uid = await client.join(
      tokenPayload.appId || APP_ID,
      channel,
      tokenPayload.token,
      uid,
    );
    const [audioTrack, videoTrack] =
      await AgoraRTC.createMicrophoneAndCameraTracks();

    state.localAudioTrack = audioTrack;
    state.localVideoTrack = videoTrack;
    state.micEnabled = true;
    state.cameraEnabled = true;

    renderLocalVideo();
    await client.publish([audioTrack, videoTrack]);

    state.joined = true;
    setMessage(`已加入频道 ${channel}`);
  } catch (error) {
    await leaveCall({ silent: true });
    setMessage(formatAgoraError(error), true);
  } finally {
    state.joining = false;
    updateUi();
  }
}

async function leaveCall(options = {}) {
  if (!state.joined && !state.joining) return;

  try {
    closeLocalTracks();
    await client.leave();
  } catch (error) {
    if (!options.silent) {
      setMessage(formatAgoraError(error), true);
    }
  } finally {
    state.joined = false;
    state.joining = false;
    state.uid = null;
    state.remoteUsers.clear();
    clearPlayer(els.localPlayer, "等待加入");
    clearPlayer(els.remotePlayer, "等待对方加入");
    els.localUid.textContent = "--";
    els.remoteUid.textContent = "--";
    updateUi();

    if (!options.silent) {
      setMessage("已离开频道");
    }
  }
}

function renderLocalVideo() {
  clearPlayer(els.localPlayer);
  state.localVideoTrack.play(els.localPlayer);
  els.localUid.textContent = String(state.uid);
}

function renderRemoteVideo(user) {
  clearPlayer(els.remotePlayer);
  user.videoTrack.play(els.remotePlayer);
  els.remoteUid.textContent = String(user.uid);
}

function clearRemoteVideo(uid) {
  if (els.remoteUid.textContent === String(uid)) {
    clearPlayer(els.remotePlayer, "等待对方加入");
    els.remoteUid.textContent = "--";
  }
}

function clearPlayer(player, placeholderText = "") {
  player.innerHTML = "";

  if (placeholderText) {
    const placeholder = document.createElement("span");
    placeholder.className = "placeholder";
    placeholder.textContent = placeholderText;
    player.appendChild(placeholder);
  }
}

function closeLocalTracks() {
  if (state.localAudioTrack) {
    state.localAudioTrack.stop();
    state.localAudioTrack.close();
  }

  if (state.localVideoTrack) {
    state.localVideoTrack.stop();
    state.localVideoTrack.close();
  }

  state.localAudioTrack = null;
  state.localVideoTrack = null;
}

async function fetchRtcToken(channelName, uid) {
  const params = new URLSearchParams({
    channelName,
    uid: String(uid),
  });

  const response = await fetch(`/rtc-token?${params.toString()}`);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || "获取 RTC token 失败");
  }

  if (!payload.token) {
    throw new Error("Token server 未返回 token");
  }

  return payload;
}

function createUid() {
  return Math.floor(100000 + Math.random() * 900000000);
}

function updateUi() {
  const busy = state.joining;
  const active = state.joined;

  els.joinButton.disabled = !client || busy || active;
  els.leaveButton.disabled = busy || !active;
  els.channelInput.disabled = busy || active;
  els.uidInput.disabled = busy || active;
  els.tokenInput.disabled = busy || active;
  els.micButton.disabled = !active || !state.localAudioTrack;
  els.cameraButton.disabled = !active || !state.localVideoTrack;

  els.connectionState.textContent = active ? "通话中" : busy ? "连接中" : "未加入";
  els.connectionState.classList.toggle("is-live", active);

  updateMediaButtons();
}

function updateMediaButtons() {
  els.micButton.setAttribute("aria-pressed", String(state.micEnabled));
  els.cameraButton.setAttribute("aria-pressed", String(state.cameraEnabled));
  els.micButton.title = state.micEnabled ? "麦克风开启" : "麦克风关闭";
  els.cameraButton.title = state.cameraEnabled ? "摄像头开启" : "摄像头关闭";
}

function setMessage(text, isError = false) {
  els.message.textContent = text;
  els.message.classList.toggle("is-error", isError);
}

function formatAgoraError(error) {
  if (!error) return "发生未知错误";

  const message = error.message || String(error);

  if (message.includes("CAN_NOT_GET_GATEWAY_SERVER")) {
    return "加入失败：请确认 AppID、证书和 token server 配置正确";
  }

  if (message.includes("PERMISSION_DENIED") || message.includes("NotAllowedError")) {
    return "浏览器拒绝了摄像头或麦克风权限";
  }

  return message;
}

updateUi();

if (!client) {
  setMessage("Agora Web SDK 加载失败，请检查网络或 CDN 访问", true);
}
