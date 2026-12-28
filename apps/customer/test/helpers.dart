import 'dart:convert';
import 'dart:io';

import 'package:car_service/brand/brand.dart';
import 'package:flutter/services.dart';

List<String> brandIds() =>
    Directory('brands')
        .listSync()
        .whereType<Directory>()
        .map((d) => d.uri.pathSegments.lastWhere((s) => s.isNotEmpty))
        .toList()
      ..sort();

Map<String, dynamic> brandJson(String id) =>
    jsonDecode(File('brands/$id/brand.json').readAsStringSync())
        as Map<String, dynamic>;

Brand brandFromDisk(String id) => Brand.fromJson(brandJson(id));

/// Reads brand files from disk. Tests run without a flavor, so the brand
/// folders are not bundled.
class BrandDiskBundle extends CachingAssetBundle {
  @override
  Future<ByteData> load(String key) async => key.startsWith('brands/')
      ? ByteData.sublistView(File(key).readAsBytesSync())
      : rootBundle.load(key);
}
