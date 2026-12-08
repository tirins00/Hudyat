import { useState } from 'react';
import { compressFloorPlanImageFile } from '../../utils/floorPlanImage.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';

/**
 * Tab 2 of CampusSetupPage: Buildings (single Building Code) and
 * auto-generated Floor Plans with direct image upload & preview.
 */
export default function CampusBuildingsTab({
  isAdmin,
  busyAction,
  buildings = [],
  floorPlans = [],
  buildingForm,
  onBuildingFormChange,
  onSaveBuilding,
  onEditBuilding,
  onDeleteBuilding,
  floorPlanForm,
  onFloorPlanFormChange,
  onSelectFloorPlanBuilding,
  onSelectFloorPlanFloor,
  onEditFloorPlan,
  onSaveFloorPlan,
  onDeleteFloorPlan,
}) {
  const [uploadError, setUploadError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const selectedBuildingObj =
    buildings.find(
      (b) =>
        String(b.id || b.code || '').toUpperCase() ===
        String(floorPlanForm.buildingId || '').toUpperCase(),
    ) || null;

  const availableFloors = (() => {
    const set = new Set();
    if (Array.isArray(selectedBuildingObj?.floors)) {
      selectedBuildingObj.floors.forEach((f) => {
        const num = Number(f);
        if (Number.isFinite(num)) set.add(num);
      });
    }
    floorPlans.forEach((fp) => {
      if (
        String(fp.buildingId || '').toUpperCase() ===
        String(floorPlanForm.buildingId || '').toUpperCase()
      ) {
        const num = Number(fp.floor);
        if (Number.isFinite(num)) set.add(num);
      }
    });
    if (set.size === 0 && floorPlanForm.floor !== '') {
      const currentNum = Number(floorPlanForm.floor);
      if (Number.isFinite(currentNum)) set.add(currentNum);
    }
    return Array.from(set).sort((a, b) => a - b);
  })();

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setUploadError('');
    setUploadingImage(true);
    try {
      const { dataUrl, width, height } =
        await compressFloorPlanImageFile(file);
      onFloorPlanFormChange({
        ...floorPlanForm,
        imageUrl: dataUrl,
        width: String(width),
        height: String(height),
      });
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : 'Failed to process selected floor plan image.',
      );
    } finally {
      setUploadingImage(false);
      event.target.value = '';
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card title="Campus Buildings" className="space-y-4">
        {isAdmin && (
          <form
            onSubmit={onSaveBuilding}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
          >
            <div>
              <label
                htmlFor="bldg-code"
                className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
              >
                Building Code
              </label>
              <input
                id="bldg-code"
                type="text"
                required
                value={buildingForm.code}
                onChange={(e) =>
                  onBuildingFormChange({
                    ...buildingForm,
                    code: e.target.value.toUpperCase(),
                  })
                }
                placeholder="e.g., NGE, RTL, GLE"
                className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold uppercase"
              />
              <p className="mt-1 text-xs font-medium text-slate-600">
                Used as both the unique Building ID and display code. Saving a
                building automatically creates default floor plan entries for
                each floor.
              </p>
            </div>

            <div>
              <label
                htmlFor="bldg-name"
                className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
              >
                Building Name
              </label>
              <input
                id="bldg-name"
                type="text"
                required
                value={buildingForm.name}
                onChange={(e) =>
                  onBuildingFormChange({ ...buildingForm, name: e.target.value })
                }
                placeholder="New Graduate & Engineering Building"
                className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label
                htmlFor="bldg-floors"
                className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
              >
                Floors (comma-separated)
              </label>
              <input
                id="bldg-floors"
                type="text"
                required
                value={buildingForm.floors}
                onChange={(e) =>
                  onBuildingFormChange({
                    ...buildingForm,
                    floors: e.target.value,
                  })
                }
                placeholder="1, 2, 3, 4"
                className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={Boolean(busyAction)}
            >
              Save Building
            </Button>
          </form>
        )}

        {buildings.length === 0 ? (
          <p className="text-sm font-medium text-slate-700">
            No buildings configured yet.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
            {buildings.map((b) => (
              <li
                key={b.id}
                className="p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-extrabold text-slate-950">
                    {b.name} ({b.code || b.id})
                  </p>
                  <p className="text-xs font-bold text-slate-600">
                    Floors:{' '}
                    {Array.isArray(b.floors) ? b.floors.join(', ') : '—'}
                  </p>
                </div>
                {isAdmin && (
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onEditBuilding(b)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => onDeleteBuilding(b.id)}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Floor Plans" className="space-y-4">
        {isAdmin && (
          <form
            onSubmit={onSaveFloorPlan}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="fp-building"
                  className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
                >
                  Building
                </label>
                <select
                  id="fp-building"
                  required
                  value={floorPlanForm.buildingId}
                  onChange={(e) => {
                    const nextBldg = e.target.value;
                    if (onSelectFloorPlanBuilding) {
                      onSelectFloorPlanBuilding(nextBldg);
                    } else {
                      onFloorPlanFormChange({
                        ...floorPlanForm,
                        buildingId: nextBldg,
                      });
                    }
                  }}
                  className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                >
                  <option value="">
                    {buildings.length === 0
                      ? 'Add a building first…'
                      : 'Select building…'}
                  </option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code || b.id} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="fp-floor"
                  className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
                >
                  Floor
                </label>
                <select
                  id="fp-floor"
                  required
                  value={String(floorPlanForm.floor ?? '')}
                  disabled={!floorPlanForm.buildingId}
                  onChange={(e) => {
                    const nextFloor = e.target.value;
                    if (onSelectFloorPlanFloor) {
                      onSelectFloorPlanFloor(nextFloor);
                    } else {
                      onFloorPlanFormChange({
                        ...floorPlanForm,
                        floor: nextFloor,
                      });
                    }
                  }}
                  className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {availableFloors.length === 0 ? (
                    <option value="">Select building first…</option>
                  ) : (
                    availableFloors.map((f) => (
                      <option key={f} value={String(f)}>
                        Floor {f}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="fp-name"
                className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
              >
                Floor Plan Name
              </label>
              <input
                id="fp-name"
                type="text"
                required
                value={floorPlanForm.name}
                onChange={(e) =>
                  onFloorPlanFormChange({
                    ...floorPlanForm,
                    name: e.target.value,
                  })
                }
                placeholder="NGE Floor 3"
                className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
              <label
                htmlFor="fp-file"
                className="block text-xs font-extrabold uppercase text-slate-700"
              >
                Upload Floor Plan Image (PNG, JPEG, WebP, SVG)
              </label>
              <input
                id="fp-file"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                disabled={uploadingImage || Boolean(busyAction)}
                onChange={handleFileChange}
                className="block w-full min-h-12 cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-extrabold file:text-white"
              />
              <p className="text-xs font-medium text-slate-600">
                Automatically resized (max 1200px) and compressed for Firestore
                offline storage. Width and height update from the image aspect
                ratio.
              </p>

              {uploadError && <ErrorBanner message={uploadError} />}

              {floorPlanForm.imageUrl && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={floorPlanForm.imageUrl}
                      alt={floorPlanForm.name || 'Floor plan thumbnail preview'}
                      className="h-16 w-20 shrink-0 rounded-lg border border-slate-300 bg-white object-contain"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-950">
                        Floor plan image ready
                      </p>
                      <p className="text-xs font-semibold text-slate-600">
                        {floorPlanForm.width}×{floorPlanForm.height}px
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setUploadError('');
                      onFloorPlanFormChange({
                        ...floorPlanForm,
                        imageUrl: '',
                      });
                    }}
                  >
                    Remove Image
                  </Button>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="fp-url"
                className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
              >
                Or Floor Plan Image URL (optional)
              </label>
              <input
                id="fp-url"
                type="text"
                value={
                  floorPlanForm.imageUrl.startsWith('data:')
                    ? ''
                    : floorPlanForm.imageUrl
                }
                onChange={(e) =>
                  onFloorPlanFormChange({
                    ...floorPlanForm,
                    imageUrl: e.target.value,
                  })
                }
                placeholder={
                  floorPlanForm.imageUrl.startsWith('data:')
                    ? 'Uploaded image attached (click Remove Image to replace with a URL)'
                    : 'https://example.com/nge-3f.png'
                }
                className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="fp-w"
                  className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
                >
                  Width (px)
                </label>
                <input
                  id="fp-w"
                  type="number"
                  min={100}
                  value={floorPlanForm.width}
                  onChange={(e) =>
                    onFloorPlanFormChange({
                      ...floorPlanForm,
                      width: e.target.value,
                    })
                  }
                  className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label
                  htmlFor="fp-h"
                  className="block text-xs font-extrabold uppercase text-slate-700 mb-1"
                >
                  Height (px)
                </label>
                <input
                  id="fp-h"
                  type="number"
                  min={100}
                  value={floorPlanForm.height}
                  onChange={(e) =>
                    onFloorPlanFormChange({
                      ...floorPlanForm,
                      height: e.target.value,
                    })
                  }
                  className="w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={uploadingImage || Boolean(busyAction)}
            >
              {uploadingImage ? 'Processing Image…' : 'Save Floor Plan'}
            </Button>
          </form>
        )}

        {floorPlans.length === 0 ? (
          <p className="text-sm font-medium text-slate-700">
            No floor plans configured yet. Save a building on the left to
            auto-generate its floor plan slots.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
            {floorPlans.map((fp) => (
              <li
                key={fp.id}
                className="p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {fp.imageUrl && (
                    <img
                      src={fp.imageUrl}
                      alt={fp.name || `${fp.buildingId} Floor ${fp.floor}`}
                      className="h-10 w-12 shrink-0 rounded border border-slate-300 bg-white object-contain"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-950 truncate">
                      {fp.name} ({fp.buildingId} · F{fp.floor})
                    </p>
                    <p className="text-xs font-bold text-slate-600">
                      {fp.width}×{fp.height}px
                      {fp.imageUrl ? ' · Image attached' : ' · Grid only'}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex gap-2">
                    {onEditFloorPlan && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onEditFloorPlan(fp)}
                      >
                        Edit
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => onDeleteFloorPlan(fp.id)}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
