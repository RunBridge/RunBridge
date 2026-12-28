# Compatibility

RunBridge sits between your treadmill and your Garmin watch. It relies on two things:

1. An **FTMS-enabled treadmill** that broadcasts over Bluetooth.
2. A **Garmin watch** that supports external speed/cadence / footpod sensors.

- **Developed using:** AssaultRunner Pro + Garmin Fenix 7 Pro Sapphire Solar
- **Treadmill compatibility:** [Test your own treadmill with the free RunBridge Companion app](/compatibility/).
- **Recorded additional watch:** Garmin Epix 2
---

## Supported (in general)

### Treadmills

RunBridge needs live **Treadmill Data** notifications with speed over Bluetooth **FTMS**.

Even if your treadmill advertises FTMS or connects to Zwift or Kinomap, use RunBridge Companion to check that it sends live speed data.

> Note: Some treadmills only broadcast FTMS once a workout is started.

<h3 id="watches">Watches</h3>

A watch must support:

- **Foot Pod** sensors, and/or
- **Running Speed/Cadence** sensors

Check that your watch can pair with an external sensor of this type over Bluetooth. Menus vary by model. Look under:

> **Settings → Sensors & Accessories → Add New**

---

## Not supported / poor fit

RunBridge is **not** a good fit if:

- Your treadmill only supports:
  - Proprietary app connections (e.g., brand-only apps) with no FTMS exposed
  - Bluetooth audio (headphone icon only)
- Your watch:
  - Does not support external running sensors
  - Cannot pair to a Bluetooth footpod or running speed/cadence sensor

---

## Recommended: check with RunBridge Companion

The easiest way to confirm FTMS support is [RunBridge Companion](/runbridge-companion/) (free on Android and iOS). It scans for nearby Bluetooth treadmills, lets you confirm manufacturer and model, checks for FTMS / Treadmill Data / live notifications, guides a short movement check while **you** stay in control of the treadmill, and shows a clear compatibility result with a confidence level.

Important:

- The app never controls treadmill speed, incline, start, or stop
- Nothing is uploaded automatically
- Diagnostics stay on your device until you choose to share them

{{STORE_BADGES}}

### Steps

1. Install **RunBridge Companion** from the store link above for your phone.
2. Stand near the treadmill, power it on, and enable Bluetooth.
3. Scan for nearby treadmills and select yours.
4. Confirm manufacturer and model if prompted.
5. Follow the in-app FTMS / live-data check (and the short movement check if offered).
6. Read the compatibility result and confidence level.

If the result is unclear, you can save diagnostics on the device and optionally share a ZIP with support.

---

<h2 id="nrf-connect">Alternative FTMS check with nRF Connect</h2>

If you can't use RunBridge Companion, try **nRF Connect for Mobile** by Nordic Semiconductor (free on iOS and Android). Seeing the FTMS service (0x1826) is evidence of FTMS support, not proof of compatibility. RunBridge needs live **Treadmill Data** notifications (characteristic **0x2ACD**) with speed.

### Steps

1. **Install the app**
   - Search for **“nRF Connect for Mobile”** in the App Store or Google Play.
   - Install and open it.

2. **Get close to the treadmill**
   - Stand near the treadmill console.
   - Make sure the treadmill is powered on and Bluetooth is enabled.

3. **Scan for devices**
   - In nRF Connect, go to the **Scanner** tab.
   - Tap **Scan**.
   - If needed, start a simple workout on the treadmill so it begins broadcasting.

4. **Find your treadmill**
   - Look for a device name that matches your treadmill brand/model, or something clearly related to it.
   - Tap that device in the list.

5. **Check for FTMS / Fitness Machine service**
   - After connecting, look at the list of services.
   - You’re interested in a service named **“Fitness Machine”** or with the UUID **0x1826**.
   - Some apps also label this as **FTMS** or **Fitness Machine Service**.

6. **Check live Treadmill Data**
   - Expand **Fitness Machine** and open **Treadmill Data (0x2ACD)**.
   - Enable notifications for that characteristic.
   - Use the treadmill controls to move the belt at a safe walking speed. Check that new values keep arriving while the belt moves. If the app shows decoded data, look for **Instantaneous Speed**.

If you don’t see the FTMS service:

- The treadmill might not expose FTMS
- Or it may only advertise FTMS after a specific mode/workout is started
- Or it only talks to a proprietary phone app

If you’re not sure what you’re seeing, grab a screenshot and email it to  
[support@runbridge.dev](mailto:support@runbridge.dev).

---

## Still not sure?

Before buying (or before spending more time troubleshooting), send us:

- Treadmill brand and model
- Garmin watch model
- A RunBridge Companion result / screenshot, or nRF Connect screenshots (optional)

to **[support@runbridge.dev](mailto:support@runbridge.dev)** and we’ll help you interpret the results.
