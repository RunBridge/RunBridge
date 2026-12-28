RunBridge Companion is a free app that checks whether your treadmill sends the live Bluetooth data RunBridge needs. Test your machine before you buy. The app can’t turn your phone into the RunBridge hardware, and you won’t need your phone for normal workouts.

Companion requires **Android 8.0 or later** on Android phones and **iOS 26.5 or later** on iPhone.

<div class="store-buttons">
  <a class="btn btn-primary" href="{{APP_STORE_URL}}">Download on the App Store</a>
  <a class="btn btn-ghost" href="{{GOOGLE_PLAY_URL}}">Get it on Google Play</a>
</div>

## What the app checks

Companion looks for the Bluetooth Fitness Machine Service (FTMS) and checks whether the treadmill sends live speed updates reliably. If the treadmill omits distance, the app checks whether RunBridge can calculate it from speed. The test also flags unusual Bluetooth behavior and identifies treadmills that require a standard FTMS control request.

## Run the test

1. Stand near the console. Turn on the treadmill, enable Bluetooth and disconnect other apps using the machine.
2. Open Companion, scan for treadmills and select yours. Confirm the brand and model if asked. If you can’t find it, start a manual workout on the console and scan again.
3. Follow the app’s movement check. Use the console to move the belt at a **safe walking speed**. You stay in control. Companion never starts or stops the belt or changes speed or incline.
4. Read the result, confidence level, reasons, limitations and suggested next step.

<figure class="companion-result">
  <img src="/Docs/companion-result.jpg" width="540" height="960" loading="lazy" alt="Verified Compatible with high confidence. Companion received nonzero speed and saw the treadmill’s own distance increase.">
  <figcaption>Example result from the Android app.</figcaption>
</figure>

## What your result means

### Verified Compatible

The test confirmed usable live data. The rest of the title tells you how the treadmill shares it.

- **Native Speed and Distance** means the treadmill sends both readings.
- **RunBridge Calculates Distance** means RunBridge can use the speed readings to calculate distance over time.
- **Control Request Required** means the treadmill requires a standard FTMS request to share data. You still operate the treadmill yourself.

[Check your watch’s Bluetooth sensor options](/guides/check-compatibility/#watches) before choosing the assembled device or the [DIY digital download on Etsy]({{DIY_ETSY_URL}}). If you already have RunBridge, [follow the quick start guide](/guides/quick-start/).

<div class="button-row">
  <a class="btn btn-primary" href="{{ASSEMBLED_ETSY_URL}}">Buy assembled on Etsy, {{ASSEMBLED_PRICE}}</a>
</div>

### Likely Compatible

The app found signs of support but couldn’t confirm all the data, often because the belt wasn’t moving. Repeat the test at a safe walking speed.

### Inconclusive

The app couldn’t gather enough evidence. Close other apps connected to the treadmill and retry with a workout running.

### Not Compatible

Hold off on buying. **FTMS Not Found** means Companion couldn’t find the fitness service. Check whether the console requires a workout to start broadcasting. **No Usable Treadmill Data** means the test didn’t receive the live readings RunBridge needs. Retry with the belt moving at a safe walking speed.

If the result is still unclear, [contact support](/guides/support-and-policies/) with your treadmill and watch models and the result. You can also [check FTMS manually with nRF Connect](/guides/check-compatibility/#nrf-connect).

{{PURCHASE_CTA}}

## Privacy and diagnostics

The test runs locally over Bluetooth. No account is required and nothing uploads automatically. Saved results and diagnostic captures stay in the app’s private storage. You can delete them in the app. Unsent captures expire after 30 days.

You decide whether and where to share a report using your phone’s share sheet. It can include the selected treadmill’s Bluetooth data, the brand and model you entered, and basic app and phone details. Companion may read the treadmill serial number locally but only includes it if you opt in. See the [privacy policy](/privacy/) for details.
