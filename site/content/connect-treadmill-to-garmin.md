Most Bluetooth treadmills that share workout data with other apps use the Fitness Machine Service (FTMS). Garmin watches generally look for a running sensor such as a foot pod, so the two usually won’t pair directly. A bridge like RunBridge translates the treadmill’s FTMS data into the running sensor signals a compatible watch expects.

{{CONNECTION_DIAGRAM}}

{{PURCHASE_CTA}}

## What you need

- A treadmill that sends live speed over Bluetooth FTMS.
- A Garmin watch that accepts an external Bluetooth running sensor.
- A RunBridge device, a USB-C cable and a 5V USB power source. A powered treadmill USB port, wall adapter or powered hub will work. The assembled device comes without a cable or power supply.

Both connections use Bluetooth. After setup, you can leave your phone behind for workouts.

## Check your treadmill first

A Bluetooth logo might mean the console can play music or connect to the manufacturer’s app. To find out whether it shares speed, run the free [RunBridge Companion test](/runbridge-companion/) next to the console. Select your treadmill and follow the movement check. Use the treadmill controls yourself and keep the belt at a safe walking speed.

Look for **Verified Compatible** and check whether your treadmill sends distance along with speed. If it sends usable speed alone, RunBridge can calculate distance from speed over time.

If the result is unclear or you can’t use the app, follow the [compatibility guide](/guides/check-compatibility/) before buying. It explains the results and how to check the live data manually.

## Check your watch

Open **Settings → Sensors & Accessories → Add New**. Look for **Foot Pod** or **Running Speed/Cadence**. Menu names vary by watch. If you’re unsure, check your model’s manual for Bluetooth support for that sensor type. Being able to pair headphones or a heart rate monitor doesn’t tell you whether the watch can use a running sensor.

## Connect RunBridge to your Garmin

1. **Plug in RunBridge.** Connect the USB-C cable to 5V USB power. The LED should light briefly. It may go dark again while the device is idle.
2. **Turn on the treadmill.** Enable Bluetooth on the console. Start a manual workout if the treadmill only broadcasts during an activity.
3. **Disconnect other apps.** End the Companion test and disconnect any phone or training app using the treadmill. Some consoles accept only one Bluetooth connection at a time.
4. **Add the foot pod.** On the watch, open the sensor menu above and choose Foot Pod or Running Speed/Cadence. Wait for **RunBridge** to appear, select it and save the sensor.
5. **Set the data source.** Open the saved RunBridge sensor. Set **Speed** to **Always**, **Distance** to **Always** and **Cal. Factor** to **100.0**. Turn **auto-calibration off**. If you normally run with another foot pod, disable it for this first test.
6. **Start an Indoor Run or Treadmill activity** on the watch. Confirm the sensor is connected. With the workout running and the belt moving, a **solid green LED** means the system is ready and data is flowing to the watch.

The [quick start guide](/guides/quick-start/) walks through the setup in detail. A fast magenta blink before you start the activity means the watch is connected but hasn’t requested running data yet.

## What RunBridge does not do

You control the treadmill. RunBridge can’t start or stop the belt, change speed or transfer incline to Garmin. It estimates cadence from pace. If you want to measure your actual steps or check the belt’s physical speed, you’ll need a different sensor.

If you already have pace and distance on the watch but they disagree with the console, [check your Garmin treadmill accuracy](/garmin-treadmill-accuracy/) before buying anything.

## If it does not connect

- **No light at all?** Unplug RunBridge for five seconds, then reconnect it. Try another USB port or adapter.
- **Watch can’t find RunBridge?** Move within a couple of feet of the device and scan again under Foot Pod.
- **Connected but distance stays at zero?** Check that the console workout has started and the belt is moving at a safe walking speed.

For other patterns, [identify the LED state](/guides/led-states/) and follow the [troubleshooting checklist](/guides/troubleshooting/).
