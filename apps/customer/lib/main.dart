import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'app_state.dart';
import 'brand/brand.dart';
import 'data/demo_repository.dart';

/// Run with a brand flavor: `flutter run --flavor nova`.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const brandId = appFlavor;
  if (brandId == null) {
    throw StateError('Pass a brand flavor, for example: --flavor nova');
  }
  final brand = await Brand.load(brandId);
  runApp(CustomerApp(brand: brand, state: AppState(DemoRepository())));
}
