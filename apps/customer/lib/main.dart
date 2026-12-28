import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'app_state.dart';
import 'brand/brand.dart';
import 'data/api_client.dart';
import 'data/api_repository.dart';

/// Phones are built with a flavor. Web builds have none, so they name the brand.
const _brandId = appFlavor ?? String.fromEnvironment('BRAND');
const _apiUrl = String.fromEnvironment('API_URL');

/// `flutter run --flavor nova --dart-define=API_URL=https://api.example.com/v1/`
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (_brandId.isEmpty) {
    throw StateError('Pass a brand flavor, for example: --flavor nova');
  }
  if (_apiUrl.isEmpty && !kIsWeb) {
    throw StateError('Pass the server: --dart-define=API_URL=https://…/v1/');
  }
  final api = ApiClient(
    // On the web the server is on the same address, unless told otherwise.
    baseUrl: Uri.base.resolve(_apiUrl.isEmpty ? '/v1/' : _apiUrl),
    store: SecureTokenStore(),
  );
  final state = AppState(ApiRepository(api));
  final (brand, _) = await (Brand.load(_brandId), state.restore()).wait;
  runApp(CustomerApp(brand: brand, state: state));
}
