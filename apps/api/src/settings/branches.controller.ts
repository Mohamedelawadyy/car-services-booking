import { Controller, Get } from '@nestjs/common';
import { CurrentStaff, type StaffActor, StaffOnly } from '../access/auth.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('branches')
export class BranchesController {
  constructor(private readonly prisma: PrismaService) {}

  /** The branches that the signed-in person works in. */
  @Get('mine')
  @StaffOnly()
  mine(@CurrentStaff() { access }: StaffActor) {
    const branches = access.branches();
    return this.prisma.branch.findMany({
      where: { active: true, ...(branches === 'all' ? {} : { id: { in: branches } }) },
      select: { id: true, nameAr: true, nameEn: true, capacity: true },
      orderBy: { createdAt: 'asc' },
    });
  }
}
