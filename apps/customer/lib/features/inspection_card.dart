import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../data/models.dart';
import '../format.dart';
import '../widgets/common.dart';
import '../widgets/remote_photo.dart';

/// How the car was when it came in. The customer checks it once, and the work
/// does not wait for that.
class InspectionCard extends StatefulWidget {
  const InspectionCard(this.booking, this.inspection, {super.key});

  final Booking booking;
  final Inspection inspection;

  @override
  State<InspectionCard> createState() => _InspectionCardState();
}

class _InspectionCardState extends State<InspectionCard> {
  var _busy = false;

  Future<void> _confirm() async {
    final state = AppScope.read(context);
    setState(() => _busy = true);
    await attempt(
      context,
      () => state.confirmInspection(widget.booking, widget.inspection),
    );
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final Inspection(:fuel, :damages, :belongings, :photos, :confirmedAt) =
        widget.inspection;
    final asks = confirmedAt == null && widget.booking.status.isOpen;
    return Card(
      color: asks ? attentionColor : null,
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              l10n.inspectionTitle,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
            ),
            if (asks) Text(l10n.inspectionAsk),
            const SizedBox(height: 12),
            Row(
              children: [
                Text(l10n.fuelLevel),
                const SizedBox(width: 12),
                Expanded(
                  child: LinearProgressIndicator(
                    value: fuel / 8,
                    minHeight: 8,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
                const SizedBox(width: 12),
                Text(l10n.fuelOf('$fuel')),
              ],
            ),
            const SizedBox(height: 12),
            if (damages.isEmpty) Text(l10n.damagesNone),
            for (final (:place, :note) in damages)
              Text.rich(
                TextSpan(
                  children: [
                    TextSpan(
                      text: '${context.damagePlace(place)}: ',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    TextSpan(text: note),
                  ],
                ),
              ),
            if (belongings.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(l10n.belongings(belongings)),
            ],
            WorkPhotos(widget.booking, photos),
            if (asks) ...[
              const SizedBox(height: 14),
              FilledButton(
                onPressed: _busy ? null : _confirm,
                child: Text(l10n.inspectionConfirm),
              ),
            ],
            if (confirmedAt != null) ...[
              const SizedBox(height: 12),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: Tag(
                  l10n.inspectionConfirmed(context.fullDate(confirmedAt)),
                  color: Tag.good,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Photos that the center took during a visit, with their captions.
class WorkPhotos extends StatelessWidget {
  const WorkPhotos(this.booking, this.photos, {super.key});

  final Booking booking;
  final List<WorkPhoto> photos;

  @override
  Widget build(BuildContext context) {
    final repository = AppScope.read(context).repository;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final photo in photos)
          Padding(
            key: ValueKey(photo.id),
            padding: const EdgeInsets.only(top: 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                RemotePhoto(load: () => repository.workPhoto(booking, photo)),
                if (photo.caption.isNotEmpty) Text(photo.caption),
              ],
            ),
          ),
      ],
    );
  }
}
