import 'package:material_ui/material_ui.dart';

/// A simple side view of a hatchback. Drawn in code so it takes brand colors.
class CarIllustration extends StatelessWidget {
  const CarIllustration({
    required this.body,
    required this.glass,
    this.width = 220,
    super.key,
  });

  final Color body;
  final Color glass;
  final double width;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: CustomPaint(
      size: Size(width, width * 0.4),
      painter: _CarPainter(body, glass),
    ),
  );
}

class _CarPainter extends CustomPainter {
  const _CarPainter(this.body, this.glass);

  final Color body;
  final Color glass;

  @override
  void paint(Canvas canvas, Size size) {
    // Drawn on a 220 x 88 grid.
    canvas.scale(size.width / 220, size.height / 88);

    final shell = Path()
      ..moveTo(8, 66)
      ..lineTo(8, 50)
      ..quadraticBezierTo(9, 43, 18, 41)
      ..lineTo(56, 34)
      ..quadraticBezierTo(76, 10, 102, 8)
      ..lineTo(150, 8)
      ..quadraticBezierTo(180, 9, 198, 34)
      ..quadraticBezierTo(211, 38, 212, 50)
      ..lineTo(212, 66)
      ..quadraticBezierTo(212, 70, 207, 70)
      ..lineTo(13, 70)
      ..quadraticBezierTo(8, 70, 8, 66)
      ..close();
    canvas.drawPath(shell, Paint()..color = body);

    final windows = Paint()..color = glass;
    canvas
      ..drawPath(
        Path()
          ..moveTo(68, 34)
          ..quadraticBezierTo(84, 16, 104, 15)
          ..lineTo(120, 15)
          ..lineTo(120, 34)
          ..close(),
        windows,
      )
      ..drawPath(
        Path()
          ..moveTo(126, 15)
          ..lineTo(148, 15)
          ..quadraticBezierTo(172, 17, 184, 34)
          ..lineTo(126, 34)
          ..close(),
        windows,
      )
      ..drawRRect(
        RRect.fromLTRBR(128, 42, 142, 45, const Radius.circular(2)),
        windows,
      )
      ..drawRRect(
        RRect.fromLTRBR(8, 47, 20, 53, const Radius.circular(3)),
        Paint()..color = const Color(0xFFFFE9A8),
      )
      ..drawRRect(
        RRect.fromLTRBR(203, 45, 212, 53, const Radius.circular(2)),
        Paint()..color = const Color(0xFFE5484D),
      );

    for (final x in const [50.0, 168.0]) {
      final center = Offset(x, 68);
      canvas
        ..drawCircle(center, 18, Paint()..color = const Color(0xFF1B1E24))
        ..drawCircle(center, 10, Paint()..color = const Color(0xFFD5D9E0))
        ..drawCircle(center, 3, Paint()..color = const Color(0xFF1B1E24));
    }
  }

  @override
  bool shouldRepaint(_CarPainter old) => old.body != body || old.glass != glass;
}
