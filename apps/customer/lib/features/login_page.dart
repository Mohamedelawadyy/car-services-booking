import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../brand/brand_theme.dart';
import '../data/models.dart';
import '../data/repository.dart';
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
  final _name = TextEditingController();
  final _otherContact = TextEditingController();

  OtpSettings? _settings;
  Set<Feature> _features = const {};
  var _loadFailed = false;

  /// The method the code went out by, or null before it is sent.
  OtpMethod? _sentBy;

  /// The first code was right, and these are the ways to confirm the contact
  /// that the center has on file.
  List<OtpMethod>? _otherMethods;
  var _registering = false;
  var _wantsOffers = false;

  /// Picked instead of the main method, for example email instead of WhatsApp.
  OtpMethod? _chosen;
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
    _name.dispose();
    _otherContact.dispose();
    super.dispose();
  }

  Future<void> _loadSettings() async {
    setState(() => _loadFailed = false);
    try {
      final repository = AppScope.read(context).repository;
      final (settings, features) = await (
        repository.otpSettings(),
        repository.features(),
      ).wait;
      if (!mounted) return;
      setState(() {
        _settings = settings;
        _features = features;
      });
    } catch (error) {
      debugPrint('Loading sign-in settings failed: $error');
      if (mounted) setState(() => _loadFailed = true);
    }
  }

  Future<void> _send(OtpMethod method) async {
    final identifier = westernDigits(_identifier.text.trim());
    final problem = _contactProblem(identifier, isPhone: method.usesPhone);
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    await _run(() async {
      await AppScope.read(context).repository.sendCode(method, identifier);
      _code.clear();
      _sentBy = method;
    });
  }

  String? _contactProblem(String contact, {required bool isPhone}) {
    final valid = (isPhone ? _egyptianMobile : _email).hasMatch(contact);
    if (valid) return null;
    return isPhone
        ? context.l10n.loginPhoneError
        : context.l10n.loginEmailError;
  }

  Future<void> _verify() => _run(() async {
    final state = AppScope.read(context);
    final code = westernDigits(_code.text.trim());
    switch (await state.repository.verifyCode(code)) {
      case SignedIn():
        await state.signedInNow();
      case RegistrationNeeded():
        _registering = true;
      case OtherContactNeeded(:final methods):
        _otherMethods = methods;
        _sentBy = null;
        _identifier.clear();
        _chosen = null;
    }
  });

  Future<void> _register() async {
    final l10n = context.l10n;
    final state = AppScope.read(context);
    final contact = westernDigits(_otherContact.text.trim());
    final problem = _name.text.trim().length < 2
        ? l10n.nameError
        : _contactProblem(contact, isPhone: !_sentBy!.usesPhone);
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    await _run(() async {
      await state.repository.register(
        name: _name.text.trim(),
        otherContact: contact,
        languageCode: state.locale.languageCode,
      );
      await state.signedInNow();
      if (_wantsOffers) await state.setWantsOffers(true);
    });
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } catch (error) {
      debugPrint('Sign-in step failed: $error');
      if (!mounted) return;
      _error = context.error(error);
      // The proof of the first code lasts minutes. Start over after that.
      if (error case ApiException(code: 'proof_expired')) _startOver();
    }
    if (mounted) setState(() => _busy = false);
  }

  void _startOver() {
    _sentBy = null;
    _otherMethods = null;
    _registering = false;
    _loadSettings();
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
      null => _identifierStep(context, _chosen ?? _methods(settings).first),
      final sentBy when _registering => _detailsStep(context, sentBy),
      final sentBy => _codeStep(context, settings, sentBy),
    };
  }

  List<OtpMethod> _methods(OtpSettings settings) =>
      _otherMethods ?? [settings.primary, ?settings.fallback];

  Widget _identifierStep(BuildContext context, OtpMethod method) {
    final l10n = context.l10n;
    final usesPhone = method.usesPhone;
    final again = _otherMethods != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          again ? l10n.otherContactTitle : l10n.loginTitle,
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        if (again)
          Text(
            l10n.otherContactBody(
              usesPhone ? l10n.loginPhoneHint : l10n.loginEmailHint,
            ),
          ),
        const SizedBox(height: 16),
        TextField(
          key: const Key('identifier'),
          controller: _identifier,
          keyboardType: usesPhone
              ? TextInputType.phone
              : TextInputType.emailAddress,
          textDirection: TextDirection.ltr,
          onSubmitted: (_) => _send(method),
          decoration: InputDecoration(
            labelText: usesPhone ? l10n.loginPhoneHint : l10n.loginEmailHint,
            hintText: usesPhone ? '01000000000' : 'name@example.com',
            errorText: _error,
          ),
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy ? null : () => _send(method),
          child: Text(l10n.sendCodeBy(context.otpMethod(method))),
        ),
        for (final other in _methods(_settings!))
          if (other.usesPhone != method.usesPhone)
            TextButton(
              onPressed: _busy
                  ? null
                  : () => setState(() {
                      _chosen = other;
                      _identifier.clear();
                      _error = null;
                    }),
              child: Text(l10n.sendCodeBy(context.otpMethod(other))),
            ),
      ],
    );
  }

  /// The first time only. The contact that got the code is already confirmed.
  Widget _detailsStep(BuildContext context, OtpMethod sentBy) {
    final l10n = context.l10n;
    final asksPhone = !sentBy.usesPhone;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          l10n.registerTitle,
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        Text(l10n.registerBody),
        const SizedBox(height: 16),
        TextField(
          key: const Key('name'),
          controller: _name,
          autofillHints: const [AutofillHints.name],
          maxLength: 100,
          decoration: InputDecoration(
            labelText: l10n.yourName,
            counterText: '',
          ),
        ),
        const SizedBox(height: 14),
        TextField(
          key: const Key('otherContact'),
          controller: _otherContact,
          keyboardType: asksPhone
              ? TextInputType.phone
              : TextInputType.emailAddress,
          textDirection: TextDirection.ltr,
          onSubmitted: (_) => _register(),
          decoration: InputDecoration(
            labelText: asksPhone ? l10n.loginPhoneHint : l10n.loginEmailHint,
            errorText: _error,
          ),
        ),
        const SizedBox(height: 8),
        if (_features.contains(Feature.campaigns))
          Material(
            type: MaterialType.transparency,
            child: CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              title: Text(l10n.marketingTitle),
              value: _wantsOffers,
              onChanged: (wants) => setState(() => _wantsOffers = wants!),
            ),
          ),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: _busy ? null : _register,
          child: Text(l10n.createAccount),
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
    // The other way that reaches the same contact.
    final fallback = _methods(settings)
        .where((m) => m != sentBy && m.usesPhone == sentBy.usesPhone)
        .firstOrNull;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          l10n.codeTitle,
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        Text(
          l10n.codeSentBy('${settings.codeLength}', context.otpMethod(sentBy)),
        ),
        const SizedBox(height: 16),
        TextField(
          key: const Key('code'),
          controller: _code,
          autofocus: true,
          keyboardType: TextInputType.number,
          textAlign: TextAlign.center,
          textDirection: TextDirection.ltr,
          maxLength: settings.codeLength,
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
        if (fallback != null)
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
