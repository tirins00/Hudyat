import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/firebase/config.js', () => ({
  app: {},
  auth: {},
  db: {},
}));

import { NODE_TYPES } from '../src/types/models.js';
import {
  buildMissingFloorPlansForBuilding,
  normalizeBuildingInput,
  normalizeFloorPlanInput,
  normalizeMapEdgeInput,
  normalizeMapNodeInput,
  normalizePolicyInput,
} from '../src/services/CampusRepository.js';
import { parseQrPayload } from '../src/services/QrCodeParser.js';

describe('CampusRepository normalizers & safety invariants', () => {
  it('enforces maxFlashHz strictly under 3 Hz in normalizePolicyInput', () => {
    const valid = normalizePolicyInput('cit-u', {
      dchDurationSec: 60,
      maxFlashHz: 2.5,
      allowPeerCheckIn: true,
    });
    expect(valid.maxFlashHz).toBe(2.5);
    expect(valid.dchDurationSec).toBe(60);

    expect(() =>
      normalizePolicyInput('cit-u', {
        dchDurationSec: 60,
        maxFlashHz: 3,
      }),
    ).toThrow(/strictly under 3 Hz/i);

    expect(() =>
      normalizePolicyInput('cit-u', {
        dchDurationSec: 60,
        maxFlashHz: 5,
      }),
    ).toThrow(/strictly under 3 Hz/i);
  });

  it('auto-generates standardized HUDYAT QR payloads in normalizeMapNodeInput', () => {
    const node = normalizeMapNodeInput('cit-u', {
      id: 'NGE-305',
      label: 'NGE 305',
      type: NODE_TYPES.ROOM,
      buildingId: 'NGE',
      floor: 3,
      x: 180,
      y: 120,
    });

    expect(node.qrCode).toBe('HUDYAT|cit-u|room|NGE-305');
    expect(parseQrPayload(node.qrCode, { expectedCampusId: 'cit-u' }).valid).toBe(
      true,
    );
  });

  it('rejects self-loop edges, zero/negative weights, and unknown node references', () => {
    const validNodes = new Set(['NGE-301', 'NGE-3F-CORR']);

    const edge = normalizeMapEdgeInput(
      'cit-u',
      {
        fromNodeId: 'NGE-301',
        toNodeId: 'NGE-3F-CORR',
        weight: 10,
        isLift: false,
      },
      validNodes,
    );
    expect(edge.id).toBe('edge-nge-301-nge-3f-corr');
    expect(edge.bidirectional).toBe(true);

    expect(() =>
      normalizeMapEdgeInput(
        'cit-u',
        { fromNodeId: 'NGE-301', toNodeId: 'NGE-301', weight: 5 },
        validNodes,
      ),
    ).toThrow(/itself/i);

    expect(() =>
      normalizeMapEdgeInput(
        'cit-u',
        { fromNodeId: 'NGE-301', toNodeId: 'NGE-3F-CORR', weight: 0 },
        validNodes,
      ),
    ).toThrow(/positive finite number/i);

    expect(() =>
      normalizeMapEdgeInput(
        'cit-u',
        { fromNodeId: 'NGE-301', toNodeId: 'UNKNOWN', weight: 10 },
        validNodes,
      ),
    ).toThrow(/unknown toNodeId/i);
  });

  it('normalizes buildings and floor plans cleanly', () => {
    const building = normalizeBuildingInput('cit-u', {
      id: 'SAL',
      name: 'Salazar Building',
      floors: '3, 1, 2, 2',
    });
    expect(building.floors).toEqual([1, 2, 3]);

    const fp = normalizeFloorPlanInput('cit-u', {
      buildingId: 'NGE',
      floor: 3,
      name: 'NGE Floor 3',
      width: 800,
      height: 600,
    });
    expect(fp.id).toBe('nge-f3');
    expect(fp.width).toBe(800);
  });

  it('derives both Firestore building ID and display code from a single trimmed, uppercased Building Code', () => {
    const rtl = normalizeBuildingInput('cit-u', {
      code: '  rtl  ',
      name: 'Rizal Technological Laboratory',
      floors: '1, 2, 3, 4',
    });

    expect(rtl.id).toBe('RTL');
    expect(rtl.code).toBe('RTL');
    expect(rtl.floors).toEqual([1, 2, 3, 4]);
  });

  it('auto-generates missing default floor plans for floors 1..4 without clobbering existing floor plan images', () => {
    const rtl = normalizeBuildingInput('cit-u', {
      code: 'RTL',
      name: 'RTL Building',
      floors: '1, 2, 3, 4',
    });

    const existingFloorPlans = [
      {
        id: 'rtl-f2',
        campusId: 'cit-u',
        buildingId: 'RTL',
        floor: 2,
        name: 'RTL Custom 2F Plan',
        imageUrl: 'data:image/webp;base64,EXISTING_IMAGE',
        width: 1000,
        height: 750,
      },
    ];

    const missing = buildMissingFloorPlansForBuilding(
      'cit-u',
      rtl,
      existingFloorPlans,
    );

    expect(missing).toHaveLength(3);
    expect(missing.map((fp) => ({
      id: fp.id,
      buildingId: fp.buildingId,
      floor: fp.floor,
      name: fp.name,
      width: fp.width,
      height: fp.height,
      imageUrl: fp.imageUrl,
    }))).toEqual([
      {
        id: 'rtl-f1',
        buildingId: 'RTL',
        floor: 1,
        name: 'RTL Floor 1',
        width: 400,
        height: 520,
        imageUrl: '',
      },
      {
        id: 'rtl-f3',
        buildingId: 'RTL',
        floor: 3,
        name: 'RTL Floor 3',
        width: 400,
        height: 520,
        imageUrl: '',
      },
      {
        id: 'rtl-f4',
        buildingId: 'RTL',
        floor: 4,
        name: 'RTL Floor 4',
        width: 400,
        height: 520,
        imageUrl: '',
      },
    ]);
    // Existing Floor 2 with attached image was untouched
    expect(missing.some((fp) => fp.floor === 2)).toBe(false);
  });
});
