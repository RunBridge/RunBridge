# Compatibility

To tell if your treadmill supports Bluetooth FTMS, use the free [RunBridge Companion app](https://runbridge.dev/runbridge-companion/) to look for the Fitness Machine Service and check that it sends live speed while the belt moves. You’ll also need a Garmin watch that accepts an external Bluetooth running sensor.

## What does Bluetooth on the console mean?

- **Bluetooth audio** lets you play sound through speakers or headphones.
- **A brand-only app** may read workout data through a private connection that other devices can’t use.
- **FTMS** is the Bluetooth [Fitness Machine Service](https://www.bluetooth.com/specifications/specs/fitness-machine-service-1-0/), a standard way for exercise equipment to share workout data.

If Zwift or Kinomap reads speed directly over the treadmill’s own Bluetooth connection, that’s a good hint, but it doesn’t prove RunBridge compatibility. A foot pod connected to one of those apps tells you nothing about the console’s Bluetooth data.

## Test with RunBridge Companion

<!-- store-badges -->

[Google Play](https://play.google.com/store/apps/details?id=dev.runbridge.companion) · [App Store](https://apps.apple.com/app/runbridge-companion/id6795531707)

<!-- /store-badges -->

1. Stand near the console, turn it on and enable Bluetooth. Disconnect other apps using the treadmill.
2. Open Companion, scan and select your treadmill. Confirm the manufacturer and model if prompted. If it doesn’t appear, start a manual workout on the console and scan again.
3. Follow the movement check at a **safe walking speed**. **You control the belt.** Companion never starts or stops the treadmill or changes speed or incline.
4. Read the result, confidence level, reasons and limitations. Nothing uploads automatically. Diagnostics stay on your phone unless you choose to share them.

## How to read the result

- **Verified Compatible** means the test found usable live data. The result tells you whether the treadmill provides distance, RunBridge calculates it from speed or a standard FTMS control request is required. Check your watch next.
- **Likely Compatible** means the test found promising signs but couldn’t verify everything. If the belt was stationary, repeat the movement check at a safe walking speed.
- **Inconclusive** means there wasn’t enough evidence to decide. Disconnect other Bluetooth apps and retry during a workout.
- **Not Compatible** means the test couldn’t find FTMS or usable treadmill data. Hold off on buying. Check the console’s workout mode and retest before ruling out the machine.

<h2 id="watches">Check your Garmin watch</h2>

On the watch, open **Settings → Sensors & Accessories → Add New**. Look for **Foot Pod** or **Running Speed/Cadence**. Names vary by model. Confirm in the watch manual that it supports this type of external sensor over **Bluetooth**. If it doesn’t, RunBridge won’t work with that watch.

<h2 id="nrf-connect">Manual FTMS check with nRF Connect</h2>

If you can’t use Companion, install **nRF Connect for Mobile** by Nordic Semiconductor from Google Play or the App Store.

1. Near the powered console, open **Scanner**, tap **Scan** and connect to your treadmill. If needed, start a workout on the console to make it visible.
2. Find **Fitness Machine Service (0x1826)**. Seeing 0x1826 alone does not prove compatibility. RunBridge needs live speed updates.
3. Expand the service and select **Treadmill Data (0x2ACD)**. Enable notifications for this characteristic.
4. Use the treadmill controls yourself to move the belt at a **safe walking speed**. Look for repeated updates while you walk. If the app decodes the values, check that **Instantaneous Speed** is above zero. Raw values alone can be hard to interpret.

## Still unsure?

Email [support@runbridge.dev](mailto:support@runbridge.dev) with the treadmill brand and model and your Garmin model. Include your Companion result or an nRF Connect screenshot if you like. You can also choose to share a diagnostic ZIP from Companion.
