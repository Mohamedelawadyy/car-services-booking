import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../brand/brand.dart';
import '../brand/brand_theme.dart';
import '../data/models.dart';
import '../format.dart';

const pagePadding = 20.0;

class BrandLogo extends StatelessWidget {
  const BrandLogo({this.size = 40, super.key});

  final double size;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(context.brand.radius * size / 80),
    child: Image.asset(
      context.brand.logoAsset,
      width: size,
      height: size,
      semanticLabel: context.text(context.brand.name),
    ),
  );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 28, bottom: 12),
    child: Text(
      text,
      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
    ),
  );
}

class EmptyMessage extends StatelessWidget {
  const EmptyMessage({required this.icon, required this.text, super.key});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 72, horizontal: 32),
    child: Column(
      children: [
        Icon(icon, size: 44, color: Theme.of(context).colorScheme.primary),
        const SizedBox(height: 16),
        Text(text, textAlign: TextAlign.center),
      ],
    ),
  );
}

/// A card that can be picked, used in the booking steps.
class ChoiceCard extends StatelessWidget {
  const ChoiceCard({
    required this.selected,
    required this.onTap,
    required this.child,
    super.key,
  });

  final bool selected;
  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Semantics(
      selected: selected,
      button: true,
      child: Card(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(context.brand.radius),
          side: BorderSide(
            color: selected ? colors.primary : colors.outlineVariant,
            width: selected ? 2 : 1,
          ),
        ),
        child: InkWell(
          onTap: onTap,
          child: Padding(padding: const EdgeInsets.all(16), child: child),
        ),
      ),
    );
  }
}

IconData serviceIcon(ServiceKind kind) => switch (kind) {
  ServiceKind.periodic => Icons.event_repeat,
  ServiceKind.oil => Icons.oil_barrel_outlined,
  ServiceKind.brakes => Icons.album_outlined,
  ServiceKind.airConditioning => Icons.ac_unit,
  ServiceKind.battery => Icons.battery_charging_full,
  ServiceKind.tires => Icons.tire_repair,
  ServiceKind.other => Icons.build_outlined,
};

/// Services in the layout the brand chose.
class ServiceList extends StatelessWidget {
  const ServiceList({
    required this.services,
    required this.onTap,
    this.selectedIds = const {},
    super.key,
  });

  final List<CarService> services;
  final ValueChanged<CarService> onTap;
  final Set<String> selectedIds;

  @override
  Widget build(BuildContext context) =>
      switch (context.brand.serviceItemLayout) {
        ServiceItemLayout.card => LayoutBuilder(
          builder: (context, constraints) => Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final service in services)
                SizedBox(
                  width: (constraints.maxWidth - 12) / 2,
                  child: _ServiceCard(
                    service: service,
                    selected: selectedIds.contains(service.id),
                    onTap: () => onTap(service),
                  ),
                ),
            ],
          ),
        ),
        ServiceItemLayout.row => Column(
          children: [
            for (final service in services)
              _ServiceRow(
                service: service,
                selected: selectedIds.contains(service.id),
                onTap: () => onTap(service),
              ),
          ],
        ),
      };
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({
    required this.service,
    required this.selected,
    required this.onTap,
  });

  final CarService service;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return ChoiceCard(
      selected: selected,
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Icon(serviceIcon(service.kind), color: colors.primary, size: 28),
              if (selected) Icon(Icons.check_circle, color: colors.primary),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            context.text(service.name),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
          ),
          Text(
            context.l10n.minutes('${service.duration.inMinutes}'),
            style: TextStyle(fontSize: 13, color: colors.onSurfaceVariant),
          ),
          const SizedBox(height: 6),
          Text(
            context.money(service.price),
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}

class _ServiceRow extends StatelessWidget {
  const _ServiceRow({
    required this.service,
    required this.selected,
    required this.onTap,
  });

  final CarService service;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected
            ? colors.primary.withValues(alpha: 0.08)
            : Colors.transparent,
        child: InkWell(
          onTap: onTap,
          child: Container(
            decoration: BoxDecoration(
              border: Border(bottom: BorderSide(color: colors.outlineVariant)),
            ),
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
            child: Row(
              children: [
                Icon(
                  selected ? Icons.check_box : serviceIcon(service.kind),
                  color: colors.primary,
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.text(service.name),
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        context.text(service.description),
                        style: TextStyle(
                          fontSize: 13,
                          color: colors.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Text(
                  context.money(service.price),
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key});

  final BookingStatus status;

  @override
  Widget build(BuildContext context) {
    final background = switch (status) {
      BookingStatus.awaitingApproval => Tag.warning,
      BookingStatus.ready || BookingStatus.delivered => Tag.good,
      BookingStatus.cancelled || BookingStatus.noShow => Tag.quiet,
      _ => Tag.info,
    };
    return Tag(context.bookingStatus(status), color: background);
  }
}

/// Behind what waits for the customer.
const attentionColor = Color(0xFFFFF1DA);

/// A short word on a light color.
class Tag extends StatelessWidget {
  const Tag(this.text, {required this.color, super.key});

  static const good = Color(0xFFCDEBD6);
  static const warning = Color(0xFFFFE3B8);
  static const info = Color(0xFFDCE6FA);
  static const quiet = Color(0xFFE3E5EA);

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(context.brand.radius),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w700,
          color: Color(0xFF15181E),
        ),
      ),
    ),
  );
}

/// A page that fetches its own data when it opens.
class LoadedBuilder<T> extends StatefulWidget {
  const LoadedBuilder({required this.load, required this.builder, super.key});

  final Future<T> Function() load;

  /// Call `reload` after a change.
  final Widget Function(BuildContext context, T data, VoidCallback reload)
  builder;

  @override
  State<LoadedBuilder<T>> createState() => _LoadedBuilderState<T>();
}

class _LoadedBuilderState<T> extends State<LoadedBuilder<T>> {
  late Future<T> _data = widget.load();

  void _reload() => setState(() => _data = widget.load());

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: _data,
    builder: (context, snapshot) {
      if (snapshot.hasError) {
        return Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(context.l10n.loadError),
              TextButton(onPressed: _reload, child: Text(context.l10n.retry)),
            ],
          ),
        );
      }
      if (!snapshot.hasData) {
        return const Center(child: CircularProgressIndicator());
      }
      return widget.builder(context, snapshot.data as T, _reload);
    },
  );
}

/// Pulling the list down fetches the customer's data again.
class PullToReload extends StatelessWidget {
  const PullToReload({required this.child, super.key});

  /// A list that always scrolls.
  final Widget child;

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: () => attempt(context, AppScope.read(context).reload),
    child: child,
  );
}

/// Runs an action, and shows why the server refused it. True when it worked.
Future<bool> attempt(
  BuildContext context,
  Future<void> Function() action,
) async {
  try {
    await action();
    return true;
  } catch (error) {
    debugPrint('Action failed: $error');
    if (context.mounted) showMessage(context, context.error(error));
    return false;
  }
}

class PriceLine extends StatelessWidget {
  const PriceLine({
    required this.label,
    required this.amount,
    this.strong = false,
    super.key,
  });

  final String label;
  final num amount;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      fontSize: strong ? 18 : 15,
      fontWeight: strong ? FontWeight.w700 : FontWeight.w400,
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        children: [
          Expanded(child: Text(label, style: style)),
          Text(context.money(amount), style: style),
        ],
      ),
    );
  }
}

/// Asks before a step that cannot be undone. Returns true to go ahead.
Future<bool> confirmDestructive(
  BuildContext context, {
  required String title,
  required String body,
  required String action,
}) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, false),
          child: Text(context.l10n.keep),
        ),
        TextButton(
          style: TextButton.styleFrom(
            foregroundColor: Theme.of(context).colorScheme.error,
          ),
          onPressed: () => Navigator.pop(context, true),
          child: Text(action),
        ),
      ],
    ),
  );
  return confirmed ?? false;
}

void showMessage(BuildContext context, String text) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
