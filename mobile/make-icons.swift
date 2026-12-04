// Draws the app icons and splash screens from the website's mark and logo.
// Run from this folder:  swift make-icons.swift
import AppKit

let mark = NSImage(contentsOfFile: "../frontend/assets/favicons/favicon-512x512.png")!
let logo = NSImage(contentsOfFile: "../frontend/logo.png")!
let paper = NSColor(red: 243/255, green: 239/255, blue: 230/255, alpha: 1)

func draw(_ path: String, _ size: Int, background: NSColor?, image: NSImage?, scale: CGFloat, round: Bool = false) {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGraphicsContext.current!.imageInterpolation = .high
    let all = NSRect(x: 0, y: 0, width: size, height: size)
    if round { NSBezierPath(ovalIn: all).addClip() }
    if let colour = background { colour.setFill(); all.fill() }
    if let picture = image {
        let width = CGFloat(size) * scale
        let height = width * picture.size.height / picture.size.width
        picture.draw(in: NSRect(x: (CGFloat(size) - width) / 2, y: (CGFloat(size) - height) / 2, width: width, height: height))
    }
    NSGraphicsContext.restoreGraphicsState()
    var data = rep.representation(using: .png, properties: [:])!
    // The App Store refuses icons with a transparency channel.
    if path.contains("AppIcon") {
        let source = rep.cgImage!
        let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        context.draw(source, in: CGRect(x: 0, y: 0, width: size, height: size))
        data = NSBitmapImageRep(cgImage: context.makeImage()!).representation(using: .png, properties: [:])!
    }
    try! data.write(to: URL(fileURLWithPath: path))
}

let ios = "ios/App/App/Assets.xcassets"
draw("\(ios)/AppIcon.appiconset/AppIcon-512@2x.png", 1024, background: .black, image: mark, scale: 1)
for name in ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"] {
    draw("\(ios)/Splash.imageset/\(name)", 2732, background: paper, image: logo, scale: 0.3)
}
let res = "android/app/src/main/res"
for (folder, size) in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)] {
    draw("\(res)/mipmap-\(folder)/ic_launcher.png", size, background: .black, image: mark, scale: 1)
    draw("\(res)/mipmap-\(folder)/ic_launcher_round.png", size, background: .black, image: mark, scale: 0.9, round: true)
    draw("\(res)/mipmap-\(folder)/ic_launcher_foreground.png", size * 9 / 4, background: nil, image: mark, scale: 0.72)
}
let manager = FileManager.default
for folder in try! manager.contentsOfDirectory(atPath: res) where folder.hasPrefix("drawable") {
    let splash = "\(res)/\(folder)/splash.png"
    if let old = NSBitmapImageRep(data: manager.contents(atPath: splash) ?? Data()) {
        let size = min(old.pixelsWide, old.pixelsHigh)
        // Android stretches nothing here: keep each file's own shape.
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: old.pixelsWide, pixelsHigh: old.pixelsHigh, bitsPerSample: 8,
            samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        paper.setFill(); NSRect(x: 0, y: 0, width: old.pixelsWide, height: old.pixelsHigh).fill()
        let width = CGFloat(size) * 0.6
        let height = width * logo.size.height / logo.size.width
        logo.draw(in: NSRect(x: (CGFloat(old.pixelsWide) - width) / 2, y: (CGFloat(old.pixelsHigh) - height) / 2, width: width, height: height))
        NSGraphicsContext.restoreGraphicsState()
        try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: splash))
    }
}
print("icons written")
