(() => {
  "use strict";

  const API_ORIGIN =
    "https://ellistrip.com";

  const EXIT_MATCH =
    location.pathname.match(
      /exit-(\d{2})/
    );

  const EXIT_NUMBER =
    EXIT_MATCH?.[1] || "01";

  const LEASE_URL =
    `${API_ORIGIN}/api/tandime/exits/${EXIT_NUMBER}/lease`;

  const elements = {
    cargoSurface:
      document.getElementById(
        "cargoSurface"
      ),

    cargoState:
      document.getElementById(
        "cargoState"
      ),

    tunnelState:
      document.getElementById(
        "tunnelState"
      ),

    countdown:
      document.getElementById(
        "countdown"
      ),

    glassCountdown:
      document.getElementById(
        "glassCountdown"
      ),

    exitNumber:
      document.getElementById(
        "exitNumber"
      ),

    errorState:
      document.getElementById(
        "errorState"
      )
  };

  let activeCargoId = "";
  let activePayloadUrl = "";
  let expiresAt = 0;
  let countdownTimer = null;

  elements.exitNumber.textContent =
    EXIT_NUMBER;

  document.title =
    `TANDIME EXIT ${EXIT_NUMBER}`;

  function clearCargo(
    tunnelState = "WAITING"
  ) {
    activeCargoId = "";
    activePayloadUrl = "";
    expiresAt = 0;

    clearInterval(
      countdownTimer
    );

    countdownTimer = null;

    elements.cargoSurface
      .replaceChildren();

    document.body.classList.remove(
      "cargo-active",
      "cargo-error"
    );

    elements.cargoState.textContent =
      "EMPTY";

    elements.tunnelState.textContent =
      tunnelState;

    elements.countdown.textContent =
      "11:00";

    if (elements.glassCountdown) {
      elements.glassCountdown.textContent =
        "11:00";
    }
  }

  function setError(message) {
    document.body.classList.add(
      "cargo-error"
    );

    elements.errorState.textContent =
      message;

    elements.cargoState.textContent =
      "ERROR";
  }

  function updateCountdown() {
    const remaining =
      Math.max(
        0,
        expiresAt - Date.now()
      );

    const totalSeconds =
      Math.ceil(
        remaining / 1000
      );

    const minutes =
      Math.floor(
        totalSeconds / 60
      );

    const seconds =
      totalSeconds % 60;

    const countdownText =
      `${String(minutes).padStart(2,"0")}:` +
      `${String(seconds).padStart(2,"0")}`;

    elements.countdown.textContent =
      countdownText;

    if (elements.glassCountdown) {
      elements.glassCountdown.textContent =
        countdownText;
    }

    if (remaining <= 0) {
      clearCargo(
        "RETURNED"
      );
    }
  }

  function buildCargoElement(
    lease
  ) {
    const type =
      String(
        lease.payloadType || ""
      ).toLowerCase();

    const payloadUrl =
      new URL(
        lease.payloadUrl,
        API_ORIGIN
      ).href;

    activePayloadUrl =
      payloadUrl;

    if (
      type.startsWith("image/")
    ) {
      const image =
        document.createElement("img");

      image.src =
        payloadUrl;

      image.alt =
        `TANDIME cargo ${lease.cargoId}`;

      image.decoding =
        "async";

      return image;
    }

    if (
      type.startsWith("video/")
    ) {
      const video =
        document.createElement("video");

      video.src =
        payloadUrl;

      video.autoplay =
        true;

      video.controls =
        true;

      video.playsInline =
        true;

      video.muted =
        false;

      return video;
    }

    if (
      type.startsWith("audio/")
    ) {
      const audio =
        document.createElement("audio");

      audio.src =
        payloadUrl;

      audio.autoplay =
        true;

      audio.controls =
        true;

      return audio;
    }

    if (
      type === "text/plain" ||
      type === "application/json" ||
      type.includes("javascript") ||
      type.includes("xml")
    ) {
      const pre =
        document.createElement("pre");

      fetch(
        payloadUrl,
        {
          cache:"no-store"
        }
      )
        .then(response => {
          if (!response.ok) {
            throw new Error(
              `Payload HTTP ${response.status}`
            );
          }

          return response.text();
        })
        .then(text => {
          pre.textContent =
            text;
        })
        .catch(error => {
          pre.textContent =
            error.message;
        });

      return pre;
    }

    if (
      type === "application/pdf"
    ) {
      const object =
        document.createElement("object");

      object.data =
        payloadUrl;

      object.type =
        "application/pdf";

      return object;
    }

    const iframe =
      document.createElement("iframe");

    iframe.src =
      payloadUrl;

    iframe.referrerPolicy =
      "no-referrer";

    iframe.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-forms allow-popups"
    );

    return iframe;
  }

  function renderLease(lease) {
    const element =
      buildCargoElement(
        lease
      );

    element.addEventListener?.(
      "error",
      () => {
        setError(
          "CARGO COULD NOT ENTER THIS EXIT"
        );
      }
    );

    elements.cargoSurface
      .replaceChildren(
        element
      );

    activeCargoId =
      String(
        lease.cargoId
      );

    expiresAt =
      Date.parse(
        lease.expiresAt
      );

    document.body.classList.add(
      "cargo-active",
      "tunnel-connected"
    );

    document.body.classList.remove(
      "cargo-error"
    );

    elements.tunnelState.textContent =
      "CONNECTED";

    elements.cargoState.textContent =
      "DISPLAYING";

    clearInterval(
      countdownTimer
    );

    countdownTimer =
      setInterval(
        updateCountdown,
        250
      );

    updateCountdown();
  }

  async function pollLease() {
    try {
      const response =
        await fetch(
          `${LEASE_URL}?t=${Date.now()}`,
          {
            cache:"no-store",

            headers:{
              Accept:
                "application/json"
            }
          }
        );

      if (!response.ok) {
        throw new Error(
          `Lease HTTP ${response.status}`
        );
      }

      const lease =
        await response.json();

      document.body.classList.add(
        "tunnel-connected"
      );

      if (
        lease.active !== true ||
        !lease.cargoId ||
        !lease.payloadUrl ||
        !lease.expiresAt
      ) {
        if (activeCargoId) {
          clearCargo(
            "RETURNED"
          );
        } else {
          elements.tunnelState.textContent =
            "CONNECTED";

          elements.cargoState.textContent =
            "EMPTY";
        }

        return;
      }

      const leaseExpiration =
        Date.parse(
          lease.expiresAt
        );

      if (
        !Number.isFinite(
          leaseExpiration
        ) ||
        leaseExpiration <=
          Date.now()
      ) {
        clearCargo(
          "RETURNED"
        );

        return;
      }

      const resolvedPayloadUrl =
        new URL(
          lease.payloadUrl,
          API_ORIGIN
        ).href;

      if (
        activeCargoId !==
          String(lease.cargoId) ||
        activePayloadUrl !==
          resolvedPayloadUrl
      ) {
        renderLease(
          lease
        );
      } else {
        expiresAt =
          leaseExpiration;
      }
    } catch (error) {
      document.body.classList.remove(
        "tunnel-connected"
      );

      elements.tunnelState.textContent =
        "SEARCHING";

      if (!activeCargoId) {
        elements.cargoState.textContent =
          "EMPTY";
      }
    }
  }

  clearCargo(
    "SEARCHING"
  );

  pollLease();

  setInterval(
    pollLease,
    1111
  );
})();
