import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';

import '../brand/brand_theme.dart';

/// A photo that only the signed-in customer may fetch.
class RemotePhoto extends StatefulWidget {
  const RemotePhoto({required this.load, this.height = 200, super.key});

  final Future<Uint8List> Function() load;
  final double height;

  @override
  State<RemotePhoto> createState() => _RemotePhotoState();
}

class _RemotePhotoState extends State<RemotePhoto> {
  late final _photo = widget.load();

  void _open(Uint8List bytes) => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) => Scaffold(
        backgroundColor: Colors.black,
        appBar: AppBar(
          backgroundColor: Colors.black,
          foregroundColor: Colors.white,
        ),
        body: Center(child: InteractiveViewer(child: Image.memory(bytes))),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(context.brand.radius * 0.7),
    child: SizedBox(
      height: widget.height,
      width: double.infinity,
      child: FutureBuilder(
        future: _photo,
        builder: (context, snapshot) => switch (snapshot) {
          AsyncSnapshot(data: final bytes?) => InkWell(
            onTap: () => _open(bytes),
            child: Image.memory(bytes, fit: BoxFit.cover, cacheHeight: 600),
          ),
          AsyncSnapshot(hasError: true) => const ColoredBox(
            color: Color(0xFFE3E5EA),
            child: Icon(Icons.broken_image_outlined),
          ),
          _ => const Center(child: CircularProgressIndicator()),
        },
      ),
    ),
  );
}
