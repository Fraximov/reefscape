# ReefScape Scanner for iOS

The companion guides you through a full circle around a rock, with optional passes at another height or with the underside facing up. It reconstructs the rock on your device and saves a textured GLB and preview in the app. The GLB uses meters based on the scan’s estimated dimensions. [Apple Object Capture guide](https://developer.apple.com/videos/play/wwdc2023/10191/)

## Run on your iPhone

1. Open `ReefScapeScanner.xcodeproj` in Xcode 16 or later.
2. In **Signing & Capabilities**, choose your Apple development team. Select a connected LiDAR-equipped iPhone or iPad with iOS or iPadOS 17 or later, then click **Run**. Enable Developer Mode on the device if prompted.
3. Tap **Start scan**. Allow camera access, frame the rock, and follow the capture ring. Once you complete a circle, you can scan from another height, flip the rock to scan its underside, or build the model.

## Move a scan to ReefScape

1. In the scan result, tap **Share GLB**. Choose **Save to Files** to import on the same phone, or **AirDrop** to send the file to a Mac.
2. Open ReefScape Studio and select **Rock library → Import**. Choose the GLB, enter one measured dimension in the calibration dialog, and save it to your library. [ReefScape Studio](https://reefscape-studio.good-pig-9925.chatgpt.site)

## Verify the converter

Run `swift test --package-path ios` from the repository root with Xcode selected. The fixture checks meter-scale bounds, triangulation, UV orientation, and the embedded texture. Camera capture and on-device reconstruction require a physical device.
