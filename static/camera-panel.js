(function () {
    const cameraBtn = document.getElementById("camera-btn");
    const cameraDialog = document.getElementById("camera-dialog");
    const cameraVideo = document.getElementById("camera-video");
    const captureBtn = document.getElementById("capture-btn");
    const burstBtn = document.getElementById("burst-btn");
    const closeCameraBtn = document.getElementById("close-camera-btn");
    let stream = null;
    let hooks = null;
    let wired = false;

    function stop() {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            stream = null;
        }
        if (cameraDialog && cameraDialog.open) cameraDialog.close();
    }

    function captureFrame() {
        if (!hooks || !cameraVideo.videoWidth || hooks.count() >= hooks.max) return false;
        const canvas = document.createElement("canvas");
        canvas.width = cameraVideo.videoWidth;
        canvas.height = cameraVideo.videoHeight;
        canvas.getContext("2d").drawImage(cameraVideo, 0, 0);
        canvas.toBlob(blob => {
            if (!blob) return;
            hooks.add(new File([blob], `camera-${Date.now()}.jpg`, {type: "image/jpeg"}));
        }, "image/jpeg", 0.9);
        return true;
    }

    function wire() {
        if (wired) return;
        wired = true;
        cameraBtn?.addEventListener("click", async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: "user"}, audio: false});
                cameraVideo.srcObject = stream;
                cameraDialog.showModal();
            } catch (error) {
                hooks?.toast("无法访问摄像头：" + error.message, "error");
            }
        });
        closeCameraBtn?.addEventListener("click", stop);
        captureBtn?.addEventListener("click", () => {
            if (!hooks) return;
            if (hooks.count() >= hooks.max) {
                hooks.toast(`每次最多添加 ${hooks.max} 张图片`, "error");
                return;
            }
            captureFrame();
        });
        burstBtn?.addEventListener("click", async () => {
            if (!hooks || !cameraVideo.videoWidth) return;
            burstBtn.disabled = true;
            captureBtn.disabled = true;
            try {
                for (let i = 0; i < hooks.max; i++) {
                    if (!captureFrame()) break;
                    if (i < hooks.max - 1) await new Promise(resolve => setTimeout(resolve, 1000));
                }
            } finally {
                burstBtn.disabled = false;
                captureBtn.disabled = false;
            }
        });
        cameraDialog?.addEventListener("click", event => {
            if (event.target === cameraDialog) stop();
        });
    }

    window.LuxCamera = {
        init(options) {
            hooks = options;
            wire();
        },
        stop
    };
})();
