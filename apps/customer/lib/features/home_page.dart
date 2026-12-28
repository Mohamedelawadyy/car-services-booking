import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../brand/brand.dart';
import '../brand/brand_theme.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/car_illustration.dart';
import '../widgets/common.dart';
import 'booking_flow.dart';
import 'bookings_page.dart';
import 'branches_page.dart';
import 'cars_page.dart';
import 'notices_page.dart';

void _open(BuildContext context, Widget page) =>
    Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));

/// Shows the home layout the brand chose.
class HomePage extends StatelessWidget {
  const HomePage({required this.onOpenRecords, super.key});

  final VoidCallback onOpenRecords;

  @override
  Widget build(BuildContext context) => PullToReload(
    child: switch (context.brand.homeLayout) {
      HomeLayout.hero => const _HeroHome(),
      HomeLayout.tiles => _TilesHome(onOpenRecords: onOpenRecords),
    },
  );
}

/// Empty when the center set no reminders for this model.
String _serviceDue(BuildContext context, Vehicle vehicle) =>
    switch (vehicle.due.firstOrNull) {
      null => '',
      ServiceDue(:final atKm?) when atKm < vehicle.odometerKm =>
        context.l10n.serviceOverdue(context.number(vehicle.odometerKm - atKm)),
      ServiceDue(:final atKm?) when atKm == vehicle.odometerKm =>
        context.l10n.serviceDueNow,
      ServiceDue(:final atKm?) => context.l10n.serviceDueIn(
        context.number(atKm - vehicle.odometerKm),
      ),
      final due => context.due(due),
    };

/// A colored header with the customer's car, then services as cards.
class _HeroHome extends StatelessWidget {
  const _HeroHome();

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final brand = context.brand;
    final colors = Theme.of(context).colorScheme;
    final next = state.openBookings.firstOrNull;
    final vehicle = state.vehicles.firstOrNull;

    return ListView(
      padding: EdgeInsets.zero,
      children: [
        Container(
          decoration: BoxDecoration(
            color: colors.primary,
            borderRadius: BorderRadius.vertical(
              bottom: Radius.circular(brand.radius * 1.6),
            ),
          ),
          child: SafeArea(
            bottom: false,
            child: DefaultTextStyle.merge(
              style: TextStyle(color: colors.onPrimary),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  pagePadding,
                  16,
                  pagePadding,
                  24,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const BrandLogo(),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            context.text(brand.name),
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        const NoticesButton(),
                      ],
                    ),
                    if (vehicle != null) ...[
                      const SizedBox(height: 22),
                      Center(
                        child: CarIllustration(
                          width: 250,
                          body: colors.onPrimary,
                          glass: Color.lerp(
                            colors.primary,
                            colors.onPrimary,
                            0.25,
                          )!,
                        ),
                      ),
                      const SizedBox(height: 18),
                      Text(
                        vehicle.title,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        _serviceDue(context, vehicle),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 16),
                      ),
                    ],
                    const SizedBox(height: 18),
                    FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: colors.secondary,
                        foregroundColor: colors.onSecondary,
                      ),
                      onPressed: () => _open(context, const BookingFlow()),
                      child: Text(context.l10n.bookNow),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(pagePadding, 0, pagePadding, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (next != null) ...[
                SectionTitle(context.l10n.nextBooking),
                BookingCard(booking: next),
              ],
              SectionTitle(context.l10n.ourServices),
              ServiceList(
                services: state.services,
                onTap: (service) =>
                    _open(context, BookingFlow(initialService: service)),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A plain header, the next booking as a colored block, then shortcut tiles.
class _TilesHome extends StatelessWidget {
  const _TilesHome({required this.onOpenRecords});

  final VoidCallback onOpenRecords;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final l10n = context.l10n;
    final colors = Theme.of(context).colorScheme;
    final next = state.openBookings.firstOrNull;
    final vehicle = state.vehicles.firstOrNull;

    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(pagePadding, 16, pagePadding, 28),
        children: [
          Row(
            children: [
              const BrandLogo(size: 48),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.text(context.brand.name),
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      context.text(context.brand.tagline),
                      style: TextStyle(color: colors.onSurfaceVariant),
                    ),
                  ],
                ),
              ),
              const NoticesButton(),
            ],
          ),
          const SizedBox(height: 20),
          Material(
            color: colors.secondary,
            borderRadius: BorderRadius.circular(context.brand.radius),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: next == null
                  ? null
                  : () => _open(context, BookingPage(bookingId: next.id)),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: DefaultTextStyle.merge(
                  style: TextStyle(color: colors.onSecondary),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(l10n.nextBooking),
                            const SizedBox(height: 4),
                            Text(
                              next == null
                                  ? l10n.noBooking
                                  : context.date(next.start),
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            if (next != null)
                              Text(
                                context.join([
                                  context.time(next.start),
                                  context.text(next.branch.name),
                                ]),
                              ),
                          ],
                        ),
                      ),
                      if (next != null) StatusBadge(next.status),
                    ],
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          GridView(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              mainAxisExtent: 112,
            ),
            children: [
              _Tile(
                icon: Icons.calendar_month,
                label: l10n.bookNow,
                emphasized: true,
                onTap: () => _open(context, const BookingFlow()),
              ),
              _Tile(
                icon: Icons.directions_car,
                label: l10n.myCars,
                onTap: () => _open(context, const CarsPage()),
              ),
              _Tile(
                icon: Icons.receipt_long,
                label: l10n.navRecords,
                onTap: onOpenRecords,
              ),
              _Tile(
                icon: Icons.location_on,
                label: l10n.branches,
                onTap: () => _open(context, const BranchesPage()),
              ),
            ],
          ),
          if (vehicle != null) ...[
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  children: [
                    CarIllustration(
                      width: 96,
                      body: colors.primary,
                      glass: Colors.white,
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            vehicle.title,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(_serviceDue(context, vehicle)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
          SectionTitle(l10n.ourServices),
          ServiceList(
            services: state.services,
            onTap: (service) =>
                _open(context, BookingFlow(initialService: service)),
          ),
        ],
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({
    required this.icon,
    required this.label,
    required this.onTap,
    this.emphasized = false,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool emphasized;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final ink = emphasized ? colors.onPrimary : colors.onSurface;
    return Card(
      color: emphasized ? colors.primary : null,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Icon(icon, size: 30, color: emphasized ? ink : colors.primary),
              Text(
                label,
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: ink,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
