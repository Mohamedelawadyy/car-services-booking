import 'package:material_ui/material_ui.dart';

import 'app.dart';
import 'app_state.dart';
import 'brand/brand.dart';
import 'brand/brand_theme.dart';
import 'data/demo_repository.dart';
import 'data/models.dart';

const _brandIds = ['nova', 'madar'];

/// Web demo that shows the same app under every brand, with a side panel that
/// stands in for the dashboard. Never shipped to a buyer.
/// Build it with `tool/build_preview.sh`.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final brands = await Future.wait(_brandIds.map(Brand.load));
  runApp(PreviewApp(brands: brands));
}

class PreviewApp extends StatefulWidget {
  const PreviewApp({required this.brands, super.key});

  final List<Brand> brands;

  @override
  State<PreviewApp> createState() => _PreviewAppState();
}

class _PreviewAppState extends State<PreviewApp> {
  final _repository = DemoRepository();
  late final _state = AppState(_repository);
  late var _brand = widget.brands.first;

  @override
  void dispose() {
    _state.dispose();
    super.dispose();
  }

  Future<void> _setOtpMethod(OtpMethod method) async {
    setState(
      () => _repository.settings = OtpSettings(
        primary: method,
        fallback: method == OtpMethod.sms ? OtpMethod.email : OtpMethod.sms,
      ),
    );
    // Show the new sign-in screen right away.
    _state.signOut();
  }

  /// Moves a booking on, and returns what to tell the person trying the demo.
  Future<String> _advanceBooking() async {
    if (!_state.signedIn) return 'ادخل الأبلكيشن الأول';
    final open = _state.openBookings.firstOrNull;
    if (open == null) return 'احجز ميعاد الأول من الأبلكيشن';
    if (_repository.advanceNextBooking() == null) {
      return 'العميل لازم يوافق أو يرفض الشغل الإضافي الأول';
    }
    await _state.reloadBookings();
    return 'حالة الحجز ${open.number} اتحدثت';
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Car service app preview',
    theme: ThemeData(
      fontFamily: 'Cairo',
      colorScheme: ColorScheme.fromSeed(seedColor: _brand.primary)
          .copyWith(primary: _brand.primary, onPrimary: inkOn(_brand.primary)),
      scaffoldBackgroundColor: const Color(0xFFE4E7EC),
    ),
    home: Directionality(
      textDirection: TextDirection.rtl,
      child: LayoutBuilder(
        builder: (context, constraints) {
          // The same keyed app moves between layouts, so resizing keeps state.
          final app = CustomerApp(key: _appKey, brand: _brand, state: _state);
          return constraints.maxWidth < 760
              ? _narrow(app)
              : _wide(app, constraints);
        },
      ),
    ),
  );

  final _appKey = GlobalKey();

  Widget _wide(Widget app, BoxConstraints constraints) {
    final height = (constraints.maxHeight - 48).clamp(480.0, 844.0);
    const width = 390.0;
    return Scaffold(
      body: Center(
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            SizedBox(
              width: 320,
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: _panel(),
              ),
            ),
            const SizedBox(width: 24),
            Container(
              width: width + 20,
              height: height + 20,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: const Color(0xFF15181E),
                borderRadius: BorderRadius.circular(44),
              ),
              // Without its own semantics container, the app's routes would hide
              // the panel from screen readers.
              child: Semantics(
                container: true,
                explicitChildNodes: true,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(34),
                  child: MediaQuery(
                    data: MediaQuery.of(context).copyWith(
                      size: Size(width, height),
                      padding: const EdgeInsets.only(top: 12),
                    ),
                    child: app,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _narrow(Widget app) => Scaffold(
    body: Column(
      children: [
        Material(
          color: const Color(0xFF15181E),
          child: SafeArea(
            bottom: false,
            child: Builder(
              builder: (context) => Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Row(
                  children: [
                    for (final brand in widget.brands)
                      TextButton(
                        style: TextButton.styleFrom(
                          foregroundColor: Colors.white,
                          backgroundColor: brand == _brand
                              ? Colors.white24
                              : null,
                        ),
                        onPressed: () => setState(() => _brand = brand),
                        child: Text(brand.name.ar),
                      ),
                    const Spacer(),
                    IconButton(
                      color: Colors.white,
                      tooltip: 'لوحة التجربة',
                      icon: const Icon(Icons.tune),
                      onPressed: () => showModalBottomSheet<void>(
                        context: context,
                        isScrollControlled: true,
                        builder: (_) => Directionality(
                          textDirection: TextDirection.rtl,
                          child: SingleChildScrollView(
                            padding: const EdgeInsets.all(24),
                            child: StatefulBuilder(
                              builder: (context, refresh) =>
                                  _panel(onChanged: () => refresh(() {})),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        Expanded(child: app),
      ],
    ),
  );

  Widget _panel({VoidCallback? onChanged}) => _PreviewPanel(
    brands: widget.brands,
    brand: _brand,
    otpMethod: _repository.settings.primary,
    onBrand: (brand) {
      setState(() => _brand = brand);
      onChanged?.call();
    },
    onOtpMethod: (method) {
      _setOtpMethod(method);
      onChanged?.call();
    },
    onAdvance: _advanceBooking,
  );
}

class _PreviewPanel extends StatefulWidget {
  const _PreviewPanel({
    required this.brands,
    required this.brand,
    required this.otpMethod,
    required this.onBrand,
    required this.onOtpMethod,
    required this.onAdvance,
  });

  final List<Brand> brands;
  final Brand brand;
  final OtpMethod otpMethod;
  final ValueChanged<Brand> onBrand;
  final ValueChanged<OtpMethod> onOtpMethod;
  final Future<String> Function() onAdvance;

  @override
  State<_PreviewPanel> createState() => _PreviewPanelState();
}

class _PreviewPanelState extends State<_PreviewPanel> {
  String? _result;

  static const _heading = TextStyle(fontSize: 16, fontWeight: FontWeight.w700);

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: [
      const Text(
        'لوحة التجربة',
        style: TextStyle(fontSize: 26, fontWeight: FontWeight.w700),
      ),
      const Text('مش جزء من الأبلكيشن. كل البيانات تجريبية.'),
      const SizedBox(height: 24),
      const Text('هوية المشتري', style: _heading),
      const SizedBox(height: 8),
      SegmentedButton<Brand>(
        showSelectedIcon: false,
        segments: [
          for (final brand in widget.brands)
            ButtonSegment(value: brand, label: Text(brand.name.ar)),
        ],
        selected: {widget.brand},
        onSelectionChanged: (value) => widget.onBrand(value.single),
      ),
      const SizedBox(height: 24),
      const Text('كود التأكيد (من لوحة التحكم)', style: _heading),
      const SizedBox(height: 8),
      SegmentedButton<OtpMethod>(
        showSelectedIcon: false,
        segments: const [
          ButtonSegment(value: OtpMethod.whatsapp, label: Text('واتساب')),
          ButtonSegment(value: OtpMethod.sms, label: Text('SMS')),
          ButtonSegment(value: OtpMethod.email, label: Text('إيميل')),
        ],
        selected: {widget.otpMethod},
        onSelectionChanged: (value) => widget.onOtpMethod(value.single),
      ),
      const SizedBox(height: 6),
      const Text('التغيير بيرجعك لشاشة الدخول. الكود دايمًا 1234.'),
      const SizedBox(height: 24),
      const Text('شغل المركز', style: _heading),
      const SizedBox(height: 8),
      FilledButton(
        onPressed: () async {
          final result = await widget.onAdvance();
          if (mounted) setState(() => _result = result);
        },
        child: const Text('انقل الحجز للحالة اللي بعدها'),
      ),
      const SizedBox(height: 6),
      Text(_result ?? 'احجز من الأبلكيشن، وبعدها حرك الحالة من هنا.'),
    ],
  );
}
