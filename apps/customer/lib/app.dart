import 'package:material_ui/material_ui.dart';

import 'app_state.dart';
import 'brand/brand.dart';
import 'brand/brand_theme.dart';
import 'features/home_shell.dart';
import 'features/login_page.dart';
import 'l10n/app_localizations.dart';

class CustomerApp extends StatelessWidget {
  const CustomerApp({required this.brand, required this.state, super.key});

  final Brand brand;
  final AppState state;

  @override
  Widget build(BuildContext context) => AppScope(
    state: state,
    child: Builder(
      builder: (context) {
        final state = AppScope.of(context);
        return MaterialApp(
          // A new key drops pages left open from the previous session.
          key: ValueKey(state.session),
          debugShowCheckedModeBanner: false,
          onGenerateTitle: (context) =>
              brand.name.of(Localizations.localeOf(context).languageCode),
          theme: buildBrandTheme(brand),
          locale: state.locale,
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: const [
            AppLocalizations.delegate,
            ...GlobalMaterialLocalizations.delegates,
          ],
          home: state.signedIn ? const HomeShell() : const LoginPage(),
        );
      },
    ),
  );
}
