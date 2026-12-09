import {
  Column,
  DatePicker,
  DatePickerInput,
  Grid,
  InlineNotification,
  NumberInput,
  Select,
  SelectItem,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  TextArea,
  Tile,
} from '@carbon/react';
import { useEffect, useState, type FC } from 'react';

import ActionButton from '@/components/core/ActionButton';
import FieldWithCounter from '@/components/core/FieldWithCounter';
import FormLock from '@/components/core/FormLock';
import { requiredLabel } from '@/utils/requiredLabel';

import type { MasterListYear } from '@/types/configuration';
import type { GenerateMasterListRequest, MasterListAdmin } from '@/types/masterListAdmin';

import { useConfirm } from '@/context/confirm/useConfirm';
import { useNotification } from '@/context/notification/useNotification';
import API from '@/services/APIs';
import { apiErrorMessage } from '@/utils/apiError';
import { isGenerationOpen } from '@/utils/masterListGeneration';
import { byteLength, overLimitError } from '@/utils/textLimits';

import './masterListAdmin.scss';

const emptyForm = (effectiveYear: string): GenerateMasterListRequest => ({
  effectiveYear,
  minHarvestCompleteDate: '',
  maxHarvestCompleteDate: '',
  minOpeningGrossAreaHa: 5,
  maxSitesPerDistrict: 12,
  comments: '',
});

/** Carbon DatePicker hands back a local Date; serialize to the `YYYY-MM-DD` the proc expects. */
const toIsoDate = (d?: Date): string => (d ? d.toISOString().slice(0, 10) : '');

// Generate-List field rules, mirroring legacy Frep700ValidationManager (and the backend).
const HARVEST_DATE_MIN = '1997-06-15';
const HARVEST_DATE_MAX = '2050-12-31';
const MAX_GROSS_AREA_HA = 99999.9999;
/**
 * Byte limit of `FREP_EVALUATION_YEAR.GENERATION_COMMENTS`, which is `VARCHAR2(4000 BYTE)`
 * (nr-mof-db V2.01258__FREP_EVALUATION_YEAR.sql). Bytes, not characters: a curly quote or
 * em-dash costs 3, so a 4000-character comment pasted from Word can overflow the column.
 */
const MAX_COMMENTS_LENGTH = 4000;

type FormErrors = Partial<
  Record<'minArea' | 'minDate' | 'maxDate' | 'maxSites' | 'comments', string>
>;

const decimalPlaces = (n: number): number => {
  const s = String(n);
  const dot = s.indexOf('.');
  return dot < 0 || s.includes('e') ? 0 : s.length - dot - 1;
};

/** Returns a map of field → message; empty when the form is valid. */
const validateGenerateForm = (f: GenerateMasterListRequest): FormErrors => {
  const errors: FormErrors = {};

  const area = f.minOpeningGrossAreaHa;
  if (area == null || Number.isNaN(area)) {
    errors.minArea = 'Min opening gross area is required.';
  } else if (area < 0 || area > MAX_GROSS_AREA_HA) {
    errors.minArea = 'Must be between 0 and 99999.9999.';
  } else if (decimalPlaces(area) > 4) {
    errors.minArea = 'At most 4 decimal places.';
  }

  const min = (f.minHarvestCompleteDate ?? '').trim();
  const max = (f.maxHarvestCompleteDate ?? '').trim();
  if (!min) {
    errors.minDate = 'Required.';
  } else if (min < HARVEST_DATE_MIN || min > HARVEST_DATE_MAX) {
    errors.minDate = 'Must be between 1997-06-15 and 2050-12-31.';
  }
  if (!max) {
    errors.maxDate = 'Required.';
  } else if (max < HARVEST_DATE_MIN || max > HARVEST_DATE_MAX) {
    errors.maxDate = 'Must be between 1997-06-15 and 2050-12-31.';
  }
  if (!errors.minDate && !errors.maxDate && min >= max) {
    errors.maxDate = 'Must be after the min harvest-complete date.';
  }

  const sites = f.maxSitesPerDistrict;
  if (sites == null || Number.isNaN(sites)) {
    errors.maxSites = 'Max sites per district is required.';
  } else if (!Number.isInteger(sites) || sites < 1 || sites > 500) {
    errors.maxSites = 'Must be a whole number between 1 and 500.';
  }

  const commentsError = overLimitError(f.comments, MAX_COMMENTS_LENGTH);
  if (commentsError) {
    errors.comments = commentsError;
  }

  return errors;
};

/** Legacy FREP700 lock state from resource_evaluation_ind: '' none, 'N' generated, 'Y' locked. */
const evalStateTag = (ind: string): { type: 'gray' | 'teal' | 'red'; label: string } => {
  if (ind === 'Y') return { type: 'red', label: 'Evaluations under way (locked)' };
  if (ind === 'N') return { type: 'teal', label: 'Generated' };
  return { type: 'gray', label: 'No list yet' };
};

const MasterListAdminPage: FC = () => {
  const { display } = useNotification();
  const confirm = useConfirm();

  const [years, setYears] = useState<MasterListYear[]>([]);
  const [effectiveYear, setEffectiveYear] = useState<string>('');
  const [criteria, setCriteria] = useState<MasterListAdmin | null>(null);
  const [form, setForm] = useState<GenerateMasterListRequest>(emptyForm(''));

  const [loading, setLoading] = useState(true);
  /**
   * Which action is in flight, if any. Three buttons on this page share one request at a time, so a
   * single boolean cannot say which one to spin — it would put the spinner on Generate while the
   * user was saving comments.
   */
  const [running, setRunning] = useState<'generate' | 'comments' | 'delete' | null>(null);
  /** Anything running locks the whole page, which is what every `disabled` here already asks. */
  const generating = running !== null;
  const [errors, setErrors] = useState<FormErrors>({});
  // Live, unlike the rest of `errors` (which is only populated on Generate). "Save comments"
  // posts straight to the API without running validateGenerateForm, so this is what stops an
  // over-limit comment on that path — the field no longer truncates for us.
  const commentsLimitError = overLimitError(form.comments, MAX_COMMENTS_LENGTH);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    // Generate screen offers every existing year PLUS the next not-yet-created year (MAX+1), so a
    // sys-admin can generate the upcoming year. `current` still marks the latest existing year, so
    // the screen defaults to the active year.
    API.configuration
      .getNewMasterListYears()
      .then((data) => {
        if (cancelled) return;
        setYears(data);
        const initialYear =
          data.find((y) => y.current)?.effectiveYear ?? data[0]?.effectiveYear ?? '';
        setEffectiveYear(initialYear);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = apiErrorMessage(err);
        display({
          kind: 'error',
          title: "We couldn't load master list years",
          subtitle: message,
          timeout: 9000,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [display]);

  useEffect(() => {
    if (!effectiveYear) return;
    let cancelled = false;
    setLoading(true);

    API.masterListAdmin
      .getMasterList(effectiveYear)
      .then((data) => {
        if (cancelled) return;
        setCriteria(data);
        setErrors({});
        setForm({
          effectiveYear: data.effectiveYear,
          minHarvestCompleteDate: data.minHarvestCompleteDate,
          maxHarvestCompleteDate: data.maxHarvestCompleteDate,
          minOpeningGrossAreaHa: data.minOpeningGrossAreaHa,
          maxSitesPerDistrict: data.maxSitesPerDistrict,
          comments: data.generationComments,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = apiErrorMessage(err);
        display({
          kind: 'error',
          title: "We couldn't load master list criteria",
          subtitle: message,
          timeout: 9000,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [display, effectiveYear]);

  // Once the user has attempted Generate (errors are showing), re-validate as they edit so a field's
  // error clears the moment it's fixed. Skipped before the first submit (empty errors) so we never
  // flag fields the user hasn't tried to submit yet.
  useEffect(() => {
    setErrors((prev) => (Object.keys(prev).length === 0 ? prev : validateGenerateForm(form)));
  }, [form]);

  const handleGenerate = async () => {
    const validationErrors = validateGenerateForm(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      display({
        kind: 'error',
        title: 'Please fix the highlighted fields',
        subtitle: 'Some eligibility criteria are missing or out of range.',
        timeout: 9000,
      });
      return;
    }
    setRunning('generate');
    try {
      const response = await API.masterListAdmin.generate(form);
      setCriteria(response);
      display({
        kind: 'success',
        title: 'Master list generated',
        subtitle: `Year ${response.effectiveYear} generated with ${response.generationStats.length} districts.`,
        timeout: 6000,
      });
    } catch (err) {
      display({
        kind: 'error',
        title: 'Generation failed',
        subtitle: apiErrorMessage(err),
        timeout: 9000,
      });
    } finally {
      setRunning(null);
    }
  };

  const runMutation = async (
    action: () => Promise<MasterListAdmin>,
    successTitle: string,
    kind: 'comments' | 'delete',
  ) => {
    setRunning(kind);
    try {
      setCriteria(await action());
      display({ kind: 'success', title: successTitle, timeout: 5000 });
    } catch (err) {
      display({
        kind: 'error',
        title: 'Action failed',
        subtitle: apiErrorMessage(err),
        timeout: 9000,
      });
    } finally {
      setRunning(null);
    }
  };

  const handleSaveComments = () => {
    if (commentsLimitError) return;
    return runMutation(
      () => API.masterListAdmin.saveComments(effectiveYear, form.comments ?? ''),
      'Comments saved',
      'comments',
    );
  };

  const handleDelete = async () => {
    if (
      !(await confirm({
        title: 'Are you sure you want to delete this master list?',
        message: (
          <>
            The generated master list for <strong>{effectiveYear}</strong> will be permanently
            deleted. This action cannot be undone.
          </>
        ),
      }))
    )
      return;
    void runMutation(
      () => API.masterListAdmin.deleteMasterList(effectiveYear),
      'Master list deleted',
      'delete',
    );
  };

  // Legacy FREP700 button rules (Frep700ButtonManager), keyed on resource_evaluation_ind, plus the
  // January 1 generation window. An action is only rendered when it is available for this year;
  // the year's state is explained by the notifications above, not by a row of dead buttons.
  //  Generate: no list yet ('') and the year has started.
  //  Save comments: a list exists ('N' or 'Y').
  //  Delete: a list exists and evaluations have not started ('N').
  // `disabled` below covers only transient states (a request in flight, an over-limit comment).
  const evalInd = criteria?.resourceEvaluationInd ?? '';
  const hasList = evalInd !== '';
  const locked = evalInd === 'Y';
  const generationOpen = isGenerationOpen(effectiveYear);
  const canGenerate = !hasList && generationOpen;
  const canSaveComments = hasList;
  const canDelete = hasList && !locked;

  return (
    <Grid fullWidth className="default-grid master-list-admin-grid">
      <Column sm={4} md={8} lg={16}>
        <h1 className="master-list-admin__title">Generate Master List</h1>
        <p className="master-list-admin__subtitle">
          Sys-admin only. Review eligibility criteria for a master list year and (re-)generate the
          provincial random list of evaluation sites.
        </p>
      </Column>

      <Column sm={4} md={8} lg={16}>
        <Tile className="master-list-admin__panel">
          {!loading && criteria && locked && (
            <InlineNotification
              className="master-list-admin__lock-note"
              kind="info"
              title="Year locked"
              subtitle="Resource evaluations are under way for this year — the list is locked, so it can't be (re-)generated or deleted."
              hideCloseButton
              lowContrast
            />
          )}
          {!loading && criteria && !hasList && !generationOpen && (
            <InlineNotification
              className="master-list-admin__lock-note"
              kind="info"
              title="Not yet available"
              subtitle={`The ${years.find((y) => y.effectiveYear === effectiveYear)?.label ?? effectiveYear} master list can be generated from January 1, ${effectiveYear}.`}
              hideCloseButton
              lowContrast
            />
          )}
          <h2>Eligibility criteria</h2>
          <div className="master-list-admin__year">
            <div className="master-list-admin__year-select">
              <Select
                id="master-list-admin-year"
                labelText="Master list year"
                value={effectiveYear}
                onChange={(e) => setEffectiveYear(e.target.value)}
                disabled={loading || years.length === 0}
              >
                {years.map((year) => (
                  <SelectItem
                    key={year.effectiveYear}
                    value={year.effectiveYear}
                    text={year.label}
                  />
                ))}
              </Select>
            </div>
            {!loading && criteria && (
              <div className="master-list-admin__generated">
                <span className="master-list-admin__label">Status</span>
                <Tag type={evalStateTag(evalInd).type} size="sm">
                  {evalStateTag(evalInd).label}
                </Tag>
              </div>
            )}
          </div>

          {loading && <SkeletonText paragraph lineCount={6} />}

          {!loading && criteria && (
            <>
              <FormLock busy={generating}>
                <div className="master-list-admin__form">
                  <DatePicker
                    className="master-list-admin__date"
                    datePickerType="single"
                    dateFormat="Y-m-d"
                    value={form.minHarvestCompleteDate ? [form.minHarvestCompleteDate] : []}
                    onChange={(dates: Date[]) =>
                      setForm({ ...form, minHarvestCompleteDate: toIsoDate(dates[0]) })
                    }
                  >
                    <DatePickerInput
                      id="mla-min-date"
                      labelText={requiredLabel('Min harvest-complete date', true)}
                      placeholder="YYYY-MM-DD"
                      disabled={generating || hasList}
                      invalid={!!errors.minDate}
                      invalidText={errors.minDate}
                    />
                  </DatePicker>
                  <DatePicker
                    className="master-list-admin__date"
                    datePickerType="single"
                    dateFormat="Y-m-d"
                    value={form.maxHarvestCompleteDate ? [form.maxHarvestCompleteDate] : []}
                    onChange={(dates: Date[]) =>
                      setForm({ ...form, maxHarvestCompleteDate: toIsoDate(dates[0]) })
                    }
                  >
                    <DatePickerInput
                      id="mla-max-date"
                      labelText={requiredLabel('Max harvest-complete date', true)}
                      placeholder="YYYY-MM-DD"
                      disabled={generating || hasList}
                      invalid={!!errors.maxDate}
                      invalidText={errors.maxDate}
                    />
                  </DatePicker>
                  <NumberInput
                    id="mla-min-area"
                    label={requiredLabel('Min opening gross area (ha)', true)}
                    value={form.minOpeningGrossAreaHa ?? 0}
                    onChange={(_e, { value }) =>
                      setForm({
                        ...form,
                        minOpeningGrossAreaHa: typeof value === 'number' ? value : Number(value),
                      })
                    }
                    step={0.5}
                    disabled={generating || hasList}
                    invalid={!!errors.minArea}
                    invalidText={errors.minArea}
                  />
                  <NumberInput
                    id="mla-max-sites"
                    label={requiredLabel('Max sites per district', true)}
                    value={form.maxSitesPerDistrict ?? 0}
                    onChange={(_e, { value }) =>
                      setForm({
                        ...form,
                        maxSitesPerDistrict: typeof value === 'number' ? value : Number(value),
                      })
                    }
                    step={1}
                    disabled={generating || hasList}
                    invalid={!!errors.maxSites}
                    invalidText={errors.maxSites}
                  />
                  {/* No maxLength: silently truncating pasted text loses content without telling
                      the admin. The counter shows the overage and validateGenerateForm blocks. */}
                  <FieldWithCounter used={byteLength(form.comments)} limit={MAX_COMMENTS_LENGTH}>
                    <TextArea
                      id="mla-comments"
                      labelText="Generation comments"
                      rows={3}
                      value={form.comments ?? ''}
                      onChange={(e) => setForm({ ...form, comments: e.target.value })}
                      invalid={Boolean(commentsLimitError || errors.comments)}
                      invalidText={commentsLimitError || errors.comments}
                    />
                  </FieldWithCounter>
                </div>
                {(canGenerate || canSaveComments || canDelete) && (
                  <div className="master-list-admin__actions">
                    {canGenerate && (
                      <ActionButton
                        busy={running === 'generate'}
                        busyLabel="Generating…"
                        onClick={() => void handleGenerate()}
                        disabled={generating || Boolean(commentsLimitError)}
                      >
                        Generate master list
                      </ActionButton>
                    )}
                    {canSaveComments && (
                      <ActionButton
                        kind="tertiary"
                        busy={running === 'comments'}
                        onClick={() => void handleSaveComments()}
                        disabled={generating || Boolean(commentsLimitError)}
                      >
                        Save comments
                      </ActionButton>
                    )}
                    {canDelete && (
                      <ActionButton
                        kind="danger--tertiary"
                        busy={running === 'delete'}
                        busyLabel="Deleting…"
                        onClick={() => void handleDelete()}
                        disabled={generating}
                      >
                        Delete list
                      </ActionButton>
                    )}
                  </div>
                )}
              </FormLock>
            </>
          )}
        </Tile>
      </Column>

      {!loading && criteria && (
        <Column sm={4} md={8} lg={16}>
          {criteria.generationStats.length === 0 ? (
            <p>No generation stats yet — generate the list to see per-district counts.</p>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeader>District</TableHeader>
                    <TableHeader>Name</TableHeader>
                    <TableHeader>Eligible</TableHeader>
                    <TableHeader>Selected</TableHeader>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {criteria.generationStats.map((stat) => (
                    <TableRow key={stat.orgUnitNo || stat.orgUnitCode}>
                      <TableCell>{stat.orgUnitCode}</TableCell>
                      <TableCell>{stat.orgUnitName}</TableCell>
                      <TableCell>{stat.eligibleSites}</TableCell>
                      <TableCell>{stat.selectedSites}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Column>
      )}
    </Grid>
  );
};

export default MasterListAdminPage;
