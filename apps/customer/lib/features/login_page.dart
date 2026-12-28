import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../brand/brand_theme.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';

final _egyptianMobile = RegExp(r'^01[0125]\d{8}$');
final _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

/// Signs in with a one-time code. The delivery method comes from the center's
/// dashboard, so it can change without a new app release.
class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _identifier = TextEditingController();
  final _code = TextEditingController();

  OtpSettings? _settings;
  var _loadFailed = false;

  /// The method the code went out by, or null before it is sent.
  OtpMethod? _sentBy;
  String? _error;
  var _busy = false;

  @override
  void initState() {
    super.initState();
    _loadSettings();
  }

  @override
  void dispose() {
    _identifier.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _loadSettings() async {
    setState(() => _loadFailed = false);
    try {
      final settings = await AppScope.read(context).repository.otpSettings();
      if (mounted) setState(() => _settings = settings);
    } catch (error) {
      debugPrint('Loading sign-in settings failed: $error');
      if (mounted) setState(() => _loadFailed = true);
    }
  }

  Future<void> _send(OtpMethod method) async {
    final identifier = westernDigits(_identifier.text.trim());
    final usesPhone = _settings!.primary.usesPhone;
    if (!(usesPhone ? _egyptianMobile : _email).hasMatch(identifier)) {
      setState(
        () => _error = usesPhone
            ? context.l10n.loginPhoneError
            : context.l10n.loginEmailError,
      );
      return;
    }
    await _run(() async {
      await AppScope.read(context).repository.sendCode(method, identifier);
      _code.clear();
      _sentBy = method;
    });
  }

  Future<void> _verify() => _run(() async {
    final state = AppScope.read(context);
    final wrongCode = context.l10n.codeError;
    if (await state.repository.verifyCode(westernDigits(_code.text.trim()))) {
      await state.signIn();
    } else {
      _error = wrongCode;
    }
  });

  Future<void> _run(Future<void> Function() action) async {
    final failed = context.l10n.actionError;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } catch (error) {
      debugPrint('Sign-in step failed: $error');
      _error = failed;
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final brand = context.brand;
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      backgroundColor: colors.primary,
      body: Column(
        children: [
          Expanded(
            child: SafeArea(
              bottom: false,
              child: Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    children: [
                      const BrandLogo(size: 84),
                      const SizedBox(height: 18),
                      Text(
                        context.text(brand.name),
                        style: TextStyle(
                          fontSize: 30,
                          fontWeight: FontWeight.w700,
                          color: colors.onPrimary,
                        ),
                      ),
                      Text(
                        context.text(brand.tagline),
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 16, color: colors.onPrimary),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: brand.background,
              borderRadius: BorderRadius.vertical(
                top: Radius.circular(brand.radius * 1.4),
              ),
            ),
            padding: const EdgeInsets.fromLTRB(24, 28, 24, 32),
            child: SafeArea(top: false, child: _buildForm(context)),
          ),
        ],
      ),
    );
  }

  Widget _buildForm(BuildContext context) {
    if (_loadFailed) {
      return Column(
        children: [
          Text(context.l10n.loadError),
          TextButton(onPressed: _loadSettings, child: Text(context.l10n.retry)),
        ],
      );
    }
    final settings = _settings;
    if (settings == null) {
      return const Center(child: CircularProgressIndicator());
    }
    return switch (_sentBy) {
      null => _identifierStep(context, settings),
      final sentBy => _codeStep(context, settings, sentBy),
    };
  }

  Widget _identifierStep(BuildContext context, OtpSettings settings) {
    final l10n = context.l10n;
    final usesPhone = settings.primary.usesPhone;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          l10n.loginTitle,
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 16),
        TextField(
          key: const Key('identifier'),
          controller: _identifier,
          keyboardType: usesPhone
              ? TextInputType.phone
              : TextInputType.emailAddress,
          textDirection: TextDirection.ltr,
          onSubmitted: (_) => _send(settings.primary),
          decoration: InputDecoration(
            labelText: usesPhone ? l10n.loginPhoneHint : l10n.loginEmailHint,
            hintText: usesPhone ? '01000000000' : 'name@example.com',
            errorText: _error,
          ),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy ? null : () => _send(settings.primary),
          child: Text(l10n.sendCodeBy(context.otpMethod(settings.primary))),
        ),
      ],
    );
  }

  Widget _codeStep(
    BuildContext context,
    OtpSettings settings,
    OtpMethod sentBy,
  ) {
    final l10n = context.l10n;
    final demoCode = AppScope.read(context).repository.demoCode;
    final fallback = settings.fallback;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          l10n.codeTitle,
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        Text(l10n.codeSentBy(context.otpMethod(sentBy))),
        const SizedBox(height: 16),
        TextField(
          key: const Key('code'),
          controller: _code,
          autofocus: true,
          keyboardType: TextInputType.number,
          textAlign: TextAlign.center,
          textDirection: TextDirection.ltr,
          maxLength: 4,
          autofillHints: const [AutofillHints.oneTimeCode],
          inputFormatters: [
            FilteringTextInputFormatter.allow(RegExp('[0-9\u0660-\u0669]')),
          ],
          onSubmitted: (_) => _verify(),
          style: const TextStyle(
            fontSize: 26,
            fontWeight: FontWeight.w700,
            letterSpacing: 12,
          ),
          decoration: InputDecoration(
            counterText: '',
            errorText: _error,
            helperText: demoCode == null ? null : l10n.codeDemo(demoCode),
          ),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy ? null : _verify,
          child: Text(l10n.confirm),
        ),
        if (fallback != null && fallback != sentBy)
          TextButton(
            onPressed: _busy ? null : () => _send(fallback),
            child: Text(l10n.codeFallback(context.otpMethod(fallback))),
          ),
        TextButton(
          onPressed: _busy
              ? null
              : () => setState(() {
                  _sentBy = null;
                  _error = null;
                }),
          child: Text(l10n.back),
        ),
      ],
    );
  }
}
