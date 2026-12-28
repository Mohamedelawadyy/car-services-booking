import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../format.dart';
import 'account_page.dart';
import 'bookings_page.dart';
import 'home_page.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  static const _every = Duration(seconds: 20);

  var _index = 0;
  late final AppLifecycleListener _lifecycle;
  Timer? _timer;

  /// This page stays under all the others, so what is open keeps itself fresh.
  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onShow: () {
        _watch();
        unawaited(AppScope.read(context).catchUp(everything: true));
      },
      onHide: () => _timer?.cancel(),
    );
    _watch();
  }

  void _watch() {
    _timer?.cancel();
    _timer = Timer.periodic(
      _every,
      (_) => unawaited(AppScope.read(context).catchUp()),
    );
  }

  @override
  void dispose() {
    _timer?.cancel();
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final l10n = context.l10n;
    return Scaffold(
      body: switch (state.status) {
        LoadStatus.loading => const Center(child: CircularProgressIndicator()),
        LoadStatus.failed => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(l10n.loadError),
              TextButton(onPressed: state.refresh, child: Text(l10n.retry)),
            ],
          ),
        ),
        LoadStatus.ready => switch (_index) {
          0 => HomePage(onOpenRecords: () => setState(() => _index = 2)),
          1 => const BookingsPage(),
          2 => const RecordsPage(),
          _ => const AccountPage(),
        },
      },
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (index) => setState(() => _index = index),
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.home_outlined),
            selectedIcon: const Icon(Icons.home),
            label: l10n.navHome,
          ),
          NavigationDestination(
            icon: const Icon(Icons.calendar_today_outlined),
            selectedIcon: const Icon(Icons.calendar_today),
            label: l10n.navBookings,
          ),
          NavigationDestination(
            icon: const Icon(Icons.receipt_long_outlined),
            selectedIcon: const Icon(Icons.receipt_long),
            label: l10n.navRecords,
          ),
          NavigationDestination(
            icon: const Icon(Icons.person_outline),
            selectedIcon: const Icon(Icons.person),
            label: l10n.navAccount,
          ),
        ],
      ),
    );
  }
}
