import 'dart:convert';

import 'package:flutter/services.dart';

import '../data/models.dart';

/// How the home screen is arranged. Buyers pick one of the ready layouts.
enum HomeLayout { hero, tiles }

/// How a service is drawn in lists.
enum ServiceItemLayout { card, row }

/// Everything that differs between two buyers of the app.
///
/// Loaded from `brands/<id>/brand.json`. Screens must read names, colors and
/// layout from here and never hardcode them.
class Brand {
  const Brand({
    required this.id,
    required this.name,
    required this.tagline,
    required this.primary,
    required this.accent,
    required this.background,
    required this.surface,
    required this.font,
    required this.radius,
    required this.homeLayout,
    required this.serviceItemLayout,
  });

  factory Brand.fromJson(Map<String, dynamic> json) {
    final colors = json['colors'] as Map<String, dynamic>;
    final layout = json['layout'] as Map<String, dynamic>;
    return Brand(
      id: json['id'] as String,
      name: LocalizedText.fromJson(json['name'] as Map<String, dynamic>),
      tagline: LocalizedText.fromJson(json['tagline'] as Map<String, dynamic>),
      primary: parseHexColor(colors['primary'] as String),
      accent: parseHexColor(colors['accent'] as String),
      background: parseHexColor(colors['background'] as String),
      surface: parseHexColor(colors['surface'] as String),
      font: json['font'] as String,
      radius: (json['radius'] as num).toDouble(),
      homeLayout: HomeLayout.values.byName(layout['home'] as String),
      serviceItemLayout: ServiceItemLayout.values.byName(
        layout['serviceItem'] as String,
      ),
    );
  }

  static Future<Brand> load(String id) async {
    final source = await rootBundle.loadString('brands/$id/brand.json');
    return Brand.fromJson(jsonDecode(source) as Map<String, dynamic>);
  }

  final String id;
  final LocalizedText name;
  final LocalizedText tagline;
  final Color primary;
  final Color accent;
  final Color background;
  final Color surface;
  final String font;
  final double radius;
  final HomeLayout homeLayout;
  final ServiceItemLayout serviceItemLayout;

  String get logoAsset => 'brands/$id/logo.png';
}

/// Parses `#RRGGBB`. Throws a [FormatException] on anything else, so a typo in
/// a brand file fails at startup instead of showing a wrong color.
Color parseHexColor(String hex) {
  if (!RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(hex)) {
    throw FormatException('Expected a #RRGGBB color', hex);
  }
  return Color(int.parse('FF${hex.substring(1)}', radix: 16));
}
