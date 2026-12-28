// Draws every icon at its exact pixel size, so nothing is ever scaled up.
// Run from the project folder: swift tools/icons.swift
import AppKit

let widths: [(CGFloat, CGFloat)] = [(0.52, 0.34), (0.32, 0.68), (0.62, 0.22)] // bold start, lighter rest

func bars(in box: CGRect, bold: NSColor, light: NSColor) {
    let bar = max(1, (box.height * 0.235).rounded())
    let gap = ((box.height - bar * 3) / 2).rounded(.down)
    let space = max(1, (box.width * 0.06).rounded())
    let radius = bar >= 6 ? bar * 0.22 : 0
    for (row, (start, rest)) in widths.enumerated() {
        let y = box.maxY - bar - CGFloat(row) * (bar + gap)
        let first = (start * box.width).rounded()
        let second = min((rest * box.width).rounded(), box.width - first - space)
        bold.setFill()
        NSBezierPath(roundedRect: CGRect(x: box.minX, y: y, width: first, height: bar), xRadius: radius, yRadius: radius).fill()
        light.setFill()
        NSBezierPath(roundedRect: CGRect(x: box.minX + first + space, y: y, width: second, height: bar), xRadius: radius, yRadius: radius).fill()
    }
}

func png(_ size: Int, _ path: String, draw: (CGFloat) -> Void) {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4,
                               hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    draw(CGFloat(size))
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
}

func toolbar(_ n: CGFloat) {
    let margin = max(1, (n * 0.07).rounded())
    let height = ((n - margin * 2) * 0.86).rounded()
    bars(in: CGRect(x: margin, y: ((n - height) / 2).rounded(.down), width: n - margin * 2, height: height),
         bold: .black, light: NSColor.black.withAlphaComponent(0.42))
}

func app(_ n: CGFloat) {
    let inset = (n * 0.05).rounded()
    let tile = CGRect(x: inset, y: inset, width: n - inset * 2, height: n - inset * 2)
    NSColor(srgbRed: 0.043, green: 0.431, blue: 0.373, alpha: 1).setFill()
    NSBezierPath(roundedRect: tile, xRadius: tile.width * 0.225, yRadius: tile.width * 0.225).fill()
    let side = (n * 0.58).rounded()
    let height = (side * 0.82).rounded()
    bars(in: CGRect(x: ((n - side) / 2).rounded(), y: ((n - height) / 2).rounded(), width: side, height: height),
         bold: .white, light: NSColor.white.withAlphaComponent(0.45))
}

for n in [16, 19, 32, 38, 48, 72, 96] { png(n, "extension/images/toolbar-\(n).png", draw: toolbar) }
for n in [48, 96, 128, 256, 512] { png(n, "extension/images/icon-\(n).png", draw: app) }
let mac = "Foothold/Foothold/Assets.xcassets/AppIcon.appiconset/mac-icon-"
for n in [16, 32, 128, 256, 512] {
    png(n, "\(mac)\(n)@1x.png", draw: app)
    png(n * 2, "\(mac)\(n)@2x.png", draw: app)
}
png(512, "Foothold/Foothold/Resources/Icon.png", draw: app)
