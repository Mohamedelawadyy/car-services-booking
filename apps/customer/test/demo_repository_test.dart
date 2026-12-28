import 'package:car_service/data/demo_repository.dart';
import 'package:car_service/data/models.dart';
import 'package:car_service/data/repository.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  // A Sunday.
  final now = DateTime(2027, 1, 3, 8);
  late DemoRepository repository;

  setUp(() => repository = DemoRepository(now: () => now));

  Future<Booking> bookFirstFreeSlot() async {
    final branch = (await repository.branches()).first;
    final slots = await repository.slots(branch, [], DateTime(2027, 1, 4));
    return repository.book(
      vehicle: (await repository.vehicles()).first,
      services: [(await repository.services()).first],
      branch: branch,
      start: slots.firstWhere((s) => s.available).start,
    );
  }

  test('a slot cannot be booked twice', () async {
    final booking = await bookFirstFreeSlot();
    expect(
      repository.book(
        vehicle: booking.vehicle,
        services: booking.services,
        branch: booking.branch,
        start: booking.start,
      ),
      throwsA(isA<ApiException>()),
    );
  });

  test('cancelling frees the slot', () async {
    final booking = await bookFirstFreeSlot();
    await repository.cancel(booking);
    final again = await bookFirstFreeSlot();
    expect(again.start, booking.start);
  });

  test('branches are closed on Friday', () async {
    final branch = (await repository.branches()).first;
    expect(await repository.slots(branch, [], DateTime(2027, 1, 8)), isEmpty);
  });

  test('work stops until the customer decides on extra work', () async {
    final booking = await bookFirstFreeSlot();
    repository
      ..advanceNextBooking()
      ..advanceNextBooking();
    final waiting = repository.advanceNextBooking()!;
    expect(waiting.status, BookingStatus.awaitingApproval);
    expect(repository.advanceNextBooking(), isNull);
    expect(waiting.total, booking.total);

    Future<Booking> answer({required bool approve}) async {
      await repository.decide(
        waiting,
        waiting.pending.single,
        approve: approve,
      );
      return (await repository.bookings()).firstWhere(
        (b) => b.id == booking.id,
      );
    }

    expect((await answer(approve: false)).total, booking.total);
    final approved = await answer(approve: true);
    expect(approved.total, booking.total + waiting.pending.single.total);
    expect(repository.advanceNextBooking()!.status, BookingStatus.ready);
  });
}
