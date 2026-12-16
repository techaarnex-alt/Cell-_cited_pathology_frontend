import CalculationInputs from "./subcomponents/CalculationInputs";
import { api } from "../../api";
import DynamicResultInput from "./subcomponents/DynamicResultInput";
import FormulaTooltip from "./subcomponents/FormulaTooltip";
import FormulaStatus from "./subcomponents/FormulaStatus";
import WidalMatrix from "./subcomponents/WidalMatrix";
import { hasObservedResult, normalizeReportItem, resultTestLabels, selectedTestNames } from "../../utils/reportRows";
import {
  canUseWidalMatrix,
  findWidalPanels,
  isCompleteWidalMatrix,
  readWidalMatrix,
} from "../../utils/widalResult";
import { useCalculationPreview } from "./useCalculationPreview";
import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  useId,
} from "react";
import {
  // LuGripVertical,
  // LuArrowUp,
  // LuArrowDown,
  LuSave,
  LuCheck,
  LuCircleAlert,
  LuTriangleAlert,
} from "react-icons/lu";
import {
  patientName,
  date,
  sortTestsByCatalogueOrder,
} from "../../utils/helpers";
import { hasPositiveNegativeReferenceRange } from "../../utils/referenceRange";
import {
  getApplicableReferenceRange,
  isAbnormalNumericResult,
} from "../../utils/genderReferenceRanges";
import { useApp } from "../../context/AppContext";

export default function ResultForm({
  report: originalReport,
  patient,
  onFinalise,
}) {
  const { testGroups, reorderReportTests, syncSavedReport, currentUser, setNotice } =
    useApp();

  const [appliedRows, setAppliedRows] = useState({});
  const [calculationInputs, setCalculationInputs] = useState(
    originalReport.calculationInputs,
  );
  const [specimenRow, setSpecimenRow] = useState("");
  const formulaDetailsGroup = useId();
  const report = useMemo(
    () => ({
      ...originalReport,
      calculationInputs,
      tests: originalReport.tests.map((row) => ({
        ...row,
        ...appliedRows[row.reportItemId],
      })),
    }),
    [originalReport, appliedRows, calculationInputs],
  );

  const applyServerRows = (items) => {
    setAppliedRows((previous) => {
      const next = { ...previous };
      for (const item of items)
        next[item._id] = normalizeReportItem(item, previous[item._id]);
      return next;
    });
  };

  // 1. Initial order:
  // If report has explicit custom order, preserve its saved displayOrder.
  // Otherwise, default strictly to Test Catalogue order.
  const [orderedRows, setOrderedRows] = useState(() => {
    const rawTests = report.tests || [];
    if (report.hasCustomItemOrder) {
      return [...rawTests].sort(
        (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0),
      );
    }
    return sortTestsByCatalogueOrder(rawTests, testGroups);
  });

  const testLabels = useMemo(
    () => resultTestLabels(orderedRows, report.bookedServices),
    [orderedRows, report.bookedServices],
  );

  // Keep orderedRows in sync if external report changes and user hasn't edited order locally
  useEffect(() => {
    const rawTests = report.tests || [];
    if (report.hasCustomItemOrder) {
      setOrderedRows(
        [...rawTests].sort(
          (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0),
        ),
      );
    } else {
      setOrderedRows(sortTestsByCatalogueOrder(rawTests, testGroups));
    }
  }, [report.tests, report.hasCustomItemOrder, testGroups]);

  // 2. Controlled values keyed by reportItemId (or test.name)
  // so values remain permanently attached to their investigation row when dragged!
  const [valuesMap, setValuesMap] = useState(() => {
    const initial = {};
    (report.tests || []).forEach((t) => {
      const key = t.reportItemId || t.name;
      initial[key] = {
        value: t.value ?? "",
        optionIds:
          Array.isArray(t.selectedOptions) && t.selectedOptions.length > 0
            ? t.selectedOptions.map((item) => item.id)
            : ["select", "radio", "multi-select"].includes(
                  t.resultConfig?.control,
                )
              ? []
              : undefined,
        remark: t.remark ?? "",
      };
    });
    return initial;
  });

  const [draftVersion, setDraftVersion] = useState(report.version);
  const [draftMessage, setDraftMessage] = useState("");
  const [draftError, setDraftError] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [allowPartial, setAllowPartial] = useState(false);
  const [review, setReview] = useState(null);
  const reviewDialog = useRef(null);
  const confirmPartial = useRef(null);
  useEffect(() => {
    if (review) reviewDialog.current.showModal();
  }, [review]);
  const canLoadApprovedFormulas = [
    "administrator",
    "pathologist",
    "technician",
  ].includes(currentUser?.role);
  const canFinalize = ["administrator", "pathologist"].includes(
    currentUser?.role,
  );
  const preview = useCalculationPreview(report, valuesMap);
  const [formulaPreviews, setFormulaPreviews] = useState({});
  const [formulaPreviewError, setFormulaPreviewError] = useState("");
  const [importSummary, setImportSummary] = useState("");
  const activeWidalPanels = useMemo(
    () => findWidalPanels(report).filter((panel) => canUseWidalMatrix(panel, valuesMap)),
    [report, valuesMap],
  );
  const widalPanelByRowKey = useMemo(() => {
    const panels = new Map();
    for (const panel of activeWidalPanels) {
      for (const key of panel.rowKeys) panels.set(key, panel);
    }
    return panels;
  }, [activeWidalPanels]);
  useEffect(() => {
    const id = originalReport.backendId || originalReport.id;
    if (!id) return;
    const controller = new AbortController();
    // StrictMode cleans up its first effect before the scheduled request begins.
    const timer = setTimeout(() => {
      api
        .reportFormulaPreviews(id, controller.signal)
        .then((records) => {
          if (!controller.signal.aborted) {
            setFormulaPreviews(records);
            setFormulaPreviewError("");
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) setFormulaPreviewError(error.message);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    originalReport.backendId,
    originalReport.id,
    importSummary,
    draftVersion,
  ]);

  const updateFieldValue = (key, field, val) => {
    setValuesMap((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        [field]: val,
      },
    }));
  };

  // Reorder & drag state
  // const [dragIndex, setDragIndex] = useState(null);
  // const [dragOverIndex, setDragOverIndex] = useState(null);
  const [isDirtyOrder, setIsDirtyOrder] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [orderSuccess, setOrderSuccess] = useState(false);

  /*
  const moveRow = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= orderedRows.length) return;
    const next = [...orderedRows];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setOrderedRows(next);
    setIsDirtyOrder(true);
    setOrderError('');
    setOrderSuccess(false);
  };
  */

  /*
  const handleDragStart = (e, index) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', String(index));
    } catch {}
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    const next = [...orderedRows];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    setOrderedRows(next);
    setIsDirtyOrder(true);
    setOrderError('');
    setOrderSuccess(false);
    setDragIndex(null);
    setDragOverIndex(null);
  };
  */

  const handleSaveOrder = async () => {
    setSavingOrder(true);
    setOrderError("");
    setOrderSuccess(false);
    try {
      const orderedItemIds = orderedRows
        .map((t) => t.reportItemId)
        .filter(Boolean);

      if (orderedItemIds.length !== orderedRows.length) {
        throw new Error(
          "Some investigations are missing report item IDs. Please save or refresh.",
        );
      }

      const ordered = await reorderReportTests(
        report.backendId || report.id || report.number,
        orderedItemIds,
      );
      setDraftVersion(ordered?.version);
      setSavingOrder(false);
      setIsDirtyOrder(false);
      setOrderSuccess(true);
      setTimeout(() => setOrderSuccess(false), 3500);
    } catch (err) {
      setSavingOrder(false);
      setOrderError(
        err.message || "Failed to save investigation order. Please retry.",
      );
    }
  };

  const observations = () =>
    orderedRows.map((test) => {
      const key = test.reportItemId || test.name;
      const vals = valuesMap[key] || {};
      return {
        ...test,
        value:
          vals.value !== undefined
            ? String(vals.value)
            : String(test.value ?? ""),
        optionIds: vals.optionIds,
        override:
          vals.override?.value && vals.override?.reason
            ? vals.override
            : undefined,
        remark: vals.remark !== undefined ? vals.remark : (test.remark ?? ""),
      };
    });
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (savingDraft) return;
    const confirmed = review && event.nativeEvent.submitter === confirmPartial.current;
    if (confirmed) reviewDialog.current.close();
    const incompleteWidal = activeWidalPanels.find((panel) => {
      const { matrix, result } = readWidalMatrix(panel, valuesMap);
      return !isCompleteWidalMatrix(matrix, result);
    });
    if (!allowPartial && incompleteWidal) {
      setDraftError("Complete all 24 Widal dilution results and the final RESULT before finalising.");
      return;
    }
    const results = observations();
    if (allowPartial) {
      // A cleared matrix can still contain serialized placeholders in older drafts.
      for (const panel of activeWidalPanels) {
        const { matrix, result } = readWidalMatrix(panel, valuesMap);
        if (!result && !Object.values(matrix).some((row) => Object.values(row).some(Boolean))) {
          for (const test of results) {
            if (panel.rowKeys.has(test.reportItemId || test.name)) test.value = "";
          }
        }
      }
      const missing = [];
      const automatic = [];
      for (const test of results) {
        if (test.formulaSnapshot || test.resultConfig?.control === "calculated") {
          if (!hasObservedResult(test.override?.value) && test.calculation?.status !== "OVERRIDDEN") {
            automatic.push(test.name);
          }
        } else if (test.optionIds ? !test.optionIds.length : !hasObservedResult(test.value)) {
          missing.push(test.name);
        }
      }
      if (missing.length + automatic.length === results.length) {
        setNotice({ type: "warning", title: "No results entered", message: "Enter at least one result before finalising a partial report." });
        return;
      }
      if (!confirmed) {
        setReview({ missing, automatic, incompleteMatrix: Boolean(incompleteWidal) });
        return;
      }
    }
    setSavingDraft(true);
    try {
      await onFinalise(
        { ...report, version: draftVersion, tests: results, allowPartial },
        event,
      );
    } finally {
      setSavingDraft(false);
    }
  };
  const attemptedFormulaLoad = useRef(false);
  const applyApprovedFormulas = useCallback(
    async (refreshStale = false) => {
      setSavingDraft(true);
      setDraftMessage("");
      setDraftError("");
      try {
        const result = await api.applyApprovedFormulas(
          report.backendId || report.id,
          draftVersion,
          refreshStale,
        );
        setDraftVersion(result.version);
        if (result.applied) {
          applyServerRows(result.items);
          syncSavedReport?.(report.backendId || report.id, {
            version: result.version,
            items: result.items,
          });
        }
        setDraftMessage(
          result.applied
            ? "Approved formulas loaded."
            : refreshStale
              ? "No eligible blank formula rows to refresh."
              : "",
        );
      } catch (error) {
        setDraftError(error.message);
      } finally {
        setSavingDraft(false);
      }
    },
    [report.backendId, report.id, draftVersion, syncSavedReport],
  );

  useEffect(() => {
    if (
      !canLoadApprovedFormulas ||
      !draftVersion ||
      attemptedFormulaLoad.current ||
      !originalReport.tests.some(
        (row) => row.formulaSnapshot || !String(row.value ?? "").trim(),
      )
    )
      return;
    attemptedFormulaLoad.current = true;
    applyApprovedFormulas();
  }, [
    applyApprovedFormulas,
    canLoadApprovedFormulas,
    draftVersion,
    originalReport.tests,
  ]);

  const importFormulas = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setSavingDraft(true);
    setImportSummary("");
    setDraftError("");
    setDraftMessage("");
    try {
      const records = JSON.parse(await file.text());
      if (!Array.isArray(records) || !records.length)
        throw new Error("Select a formula JSON export.");
      const formulas = records.map(({ key, versions, activeVersion }) => {
        const active = versions?.find(
          (v) => v.number === activeVersion && v.approvedAt,
        );
        if (!active?.definition)
          throw new Error("Missing approved active version for " + key);
        const definition = { ...active.definition };
        if (
          definition.outputType === "category" &&
          definition.outputUnit === null
        )
          definition.outputUnit = "";
        if (
          definition.outputType === "category" &&
          definition.decimalPlaces == null
        )
          definition.decimalPlaces = 0;
        return { key, definition };
      });
      if (
        !window.confirm(
          "Approve and activate missing formulas for your current laboratory? Existing keys will be preserved. Eligible blank rows will be updated.\n\n" +
            formulas
              .map((f) => f.key + " = " + f.definition.expression)
              .join("\n"),
        )
      )
        return;
      const result = await api.formulas("/import-active", "POST", { formulas });
      setImportSummary(
        result.imported +
          " imported, " +
          result.unchanged +
          " already active." +
          (result.conflicts.length
            ? " Review existing keys: " + result.conflicts.join(", ")
            : ""),
      );
      await applyApprovedFormulas();
    } catch (error) {
      setDraftError(error.message);
    } finally {
      setSavingDraft(false);
    }
  };

  const saveDraft = async () => {
    setSavingDraft(true);
    setDraftMessage("");
    setDraftError("");
    try {
      const updated = await api.saveResults(
        report.backendId || report.id,
        observations().map((row) => ({
          reportItemId: row.reportItemId,
          testName: row.name,
          remark: row.remark,
          ...(row.formulaSnapshot || row.resultConfig?.control === "calculated"
            ? row.override
              ? { override: row.override }
              : {}
            : row.optionIds
              ? { optionIds: row.optionIds }
              : { value: row.value }),
        })),
        draftVersion,
      );
      setDraftVersion(updated.version);
      applyServerRows(updated.items);
      setCalculationInputs(
        updated.calculationInputs ?? report.calculationInputs,
      );
      syncSavedReport?.(report.backendId || report.id, updated);
      const discrepancies = updated.items.filter((item) => {
        const local = preview[item._id];
        return (
          local?.calculation?.status === "CALCULATED" &&
          !valuesMap[item._id]?.override?.value &&
          (item.calculation?.status !== "CALCULATED" ||
            item.value !== local.value)
        );
      });
      setDraftMessage(
        discrepancies.length
          ? "Draft saved with backend results. Review calculation differences for " +
              discrepancies.map((item) => item.testNameSnapshot).join(", ") +
              "."
          : "Draft results saved.",
      );
    } catch (error) {
      setDraftError(error.message || "Could not save draft results.");
    } finally {
      setSavingDraft(false);
    }
  };

  const updateWidalValues = (serializedValues) => {
    setValuesMap((previous) => {
      const next = { ...previous };
      for (const [key, value] of Object.entries(serializedValues)) {
        next[key] = { ...(previous[key] || {}), value, optionIds: undefined };
      }
      return next;
    });
  };

  return (
    <form className="panel result-form" onSubmit={handleSubmit}>
      <dialog ref={reviewDialog} className="partial-review" aria-labelledby="partial-title"
        aria-describedby="partial-description" onClose={() => setReview(null)}>
        {review && <>
          <div className="partial-review-heading">
            <span><LuTriangleAlert aria-hidden="true" /></span>
            <div>
              <h2 id="partial-title">Finalise partial report?</h2>
              <p id="partial-description">
                {review.missing.length > 0 && (review.missing.length === 1
                  ? "1 result is missing. " : `${review.missing.length} results are missing. `)}
                {review.incompleteMatrix && "The Widal matrix is incomplete. "}
                {review.missing.length || review.automatic.length
                  ? "The report will omit the results listed below."
                  : "The report will include only entered results."}
              </p>
            </div>
          </div>
          {(review.missing.length > 0 || review.automatic.length > 0) && (
            <div className="partial-review-list" tabIndex={0} role="region" aria-label="Results to omit">
              {review.missing.length > 0 && <ul>{review.missing.map((name, i) => <li key={i}>{name}</li>)}</ul>}
              {review.automatic.length > 0 && <>
                <strong>Automatic calculations</strong>
                <ul>{review.automatic.map((name, i) => <li key={i}>{name}</li>)}</ul>
              </>}
            </div>
          )}
          <div className="partial-review-actions">
            <button type="button" autoFocus onClick={() => reviewDialog.current.close()}>Cancel</button>
            <button type="submit" ref={confirmPartial} disabled={savingDraft}>Finalise partial report</button>
          </div>
        </>}
      </dialog>
      <header>
        <div>
          <h2>
            {report.number} · {patientName(patient)}
          </h2>
          <p>{selectedTestNames(report).join(", ")}</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {report.hasCustomItemOrder && (
            <span
              style={{
                fontSize: "11px",
                fontWeight: 650,
                color: "#15803d",
                background: "#dcfce7",
                padding: "3px 8px",
                borderRadius: "4px",
              }}
            >
              Custom Order Saved
            </span>
          )}
          <span className="status draft">Draft</span>
        </div>
      </header>

      {/* Reorder Toolbar */}
      {(isDirtyOrder || savingOrder || orderError || orderSuccess) && (
        <div className="result-order-toolbar">
          {/* <p className="reorder-instructions">
          <LuGripVertical /> Drag rows to adjust investigation sequence for results and report.
        </p> */}
          <div className="order-actions-group">
            {orderSuccess && (
              <span
                style={{ fontSize: "12px", color: "#15803d", fontWeight: 600 }}
              >
                <LuCheck
                  style={{ verticalAlign: "middle", marginRight: "4px" }}
                />{" "}
                Order saved!
              </span>
            )}
            {/* Show the save button only while there are order changes or a save is in progress. */}
            {(isDirtyOrder || savingOrder || orderError) && (
              <button
                type="button"
                className={`save-order-btn ${isDirtyOrder ? "is-dirty" : ""}`}
                onClick={handleSaveOrder}
                disabled={savingOrder}
                title="Save changes to database"
              >
                <LuSave /> {savingOrder ? "Saving Order..." : "Save New Order"}
              </button>
            )}
          </div>
        </div>
      )}

      {orderError && (
        <div className="reorder-error-banner" role="alert">
          <span>
            <LuCircleAlert
              style={{ verticalAlign: "middle", marginRight: "6px" }}
            />
            {orderError}
          </span>
          <button
            type="button"
            className="reorder-retry-btn"
            onClick={handleSaveOrder}
          >
            Retry
          </button>
        </div>
      )}

      {orderSuccess && (
        <div className="reorder-success-banner" role="status">
          <LuCheck /> Investigation order updated successfully. This sequence
          will appear in Result Entry and the generated report / PDF.
        </div>
      )}

      <CalculationInputs
        reportId={report.backendId || report.id}
        rows={report.tests}
        version={draftVersion}
        busy={savingDraft}
        preview={preview}
        canResolve={canFinalize}
        bookedServices={report.bookedServices}
        evidence={report.calculationInputs}
        selection={specimenRow}
        setSelection={setSpecimenRow}
        onSaved={(updated) => {
          setDraftVersion(updated.version);
          applyServerRows(updated.items);
          setCalculationInputs(
            updated.calculationInputs ?? report.calculationInputs,
          );
          syncSavedReport?.(report.backendId || report.id, updated);
        }}
      />
      {(preview.error || formulaPreviewError) && (
        <p role="alert">{preview.error || formulaPreviewError}</p>
      )}
      <div className="table-scroll">
        <table className="app-table result-table clinical-result-table">
          <thead>
            <tr>
              <th className="th-drag">Order</th>
              <th>Test</th>
              <th>Formula</th>
              <th>Value</th>
              <th>Unit</th>
              <th>Reference range</th>
              <th>Remark</th>
            </tr>
          </thead>
          <tbody>
            {(() => {
              const renderedWidalServices = new Set();
              return orderedRows.map((test, index) => {
                const rowKey = test.reportItemId || test.name;
                const widalPanel = widalPanelByRowKey.get(rowKey);
                if (widalPanel) {
                  if (renderedWidalServices.has(widalPanel.serviceId)) return null;
                  renderedWidalServices.add(widalPanel.serviceId);
                  return (
                    <tr key={`widal-${widalPanel.serviceId}`} className="result-row widal-result-row">
                      <td colSpan="7">
                        <WidalMatrix
                          panel={widalPanel}
                          values={valuesMap}
                          onChange={updateWidalValues}
                        />
                      </td>
                    </tr>
                  );
                }
              const currentVals = valuesMap[rowKey] || {
                value: test.value ?? "",
                remark: test.remark ?? "",
              };
              const calculated = preview[rowKey];
              const referenceRange = getApplicableReferenceRange(
                test,
                patient,
                test.range,
              );
              const selectedLabel =
                currentVals.optionIds?.length === 1
                  ? test.resultConfig?.options?.find(
                      (item) => item.id === currentVals.optionIds[0],
                    )?.label
                  : undefined;
              const observedValue = test.formulaSnapshot
                ? calculated?.value
                : (selectedLabel ?? currentVals.value);
              const isAbnormal = isAbnormalNumericResult(
                observedValue,
                referenceRange,
              );
              const isAboGroup = /^abo\s+group$/i.test(test.name || "");
              const isPositiveNegativeTest =
                hasPositiveNegativeReferenceRange(referenceRange) ||
                /non[- ]reactive/i.test(referenceRange || "");
              const fixedResultOptions = isAboGroup
                ? ["A", "B", "O", "AB"]
                : isPositiveNegativeTest
                  ? ["Negative", "Positive"]
                  : [];
              const options = test.legacyResultOptions || [];

              return (
                <tr key={rowKey} className="result-row">
                  <td className="td-drag">
                    <div className="drag-cell-content">
                      {/* <span
                        className="row-drag-handle"
                        title="Drag to reorder investigation"
                      >
                        <LuGripVertical />
                      </span> */}
                      <span className="row-order-badge">#{index + 1}</span>
                      {/* <div className="row-arrow-buttons">
                        <button
                          type="button"
                          className="row-arrow-btn"
                          disabled={index === 0}
                          onClick={() => moveRow(index, -1)}
                          title="Move up"
                        >
                          <LuArrowUp />
                        </button>
                        <button
                          type="button"
                          className="row-arrow-btn"
                          disabled={index === orderedRows.length - 1}
                          onClick={() => moveRow(index, 1)}
                          title="Move down"
                        >
                          <LuArrowDown />
                        </button>
                      </div> */}
                    </div>
                  </td>
                  <td>
                    <div className="result-test-labels">
                      <b>{test.name}</b>
                      {testLabels.has(test) && (
                        <small>{testLabels.get(test)}</small>
                      )}
                    </div>
                  </td>
                  <td>
                    <FormulaTooltip
                      group={formulaDetailsGroup}
                      snapshot={test.formulaSnapshot || formulaPreviews[rowKey]}
                      calculation={calculated?.calculation}
                      canEdit={["administrator", "pathologist"].includes(
                        currentUser?.role,
                      )}
                    />
                  </td>
                  <td>
                    <div
                      className={
                        "result-observed-field" +
                        (isAbnormal ? " abnormal-result-value" : "")
                      }
                    >
                      {fixedResultOptions.length ? (
                        <select
                          name={rowKey}
                          data-report-item-id={test.reportItemId}
                          aria-label={test.name + " result"}
                          value={currentVals.value || selectedLabel || ""}
                          onChange={(e) =>
                            setValuesMap((previous) => ({
                              ...previous,
                              [rowKey]: {
                                ...(previous[rowKey] || {}),
                                value: e.target.value,
                                optionIds: undefined,
                              },
                            }))
                          }
                          required={!allowPartial && !test.optional}
                        >
                          <option value="">Select result</option>
                          {fixedResultOptions.map((option) => (
                            <option key={option}>{option}</option>
                          ))}
                        </select>
                      ) : test.resultConfig || test.formulaSnapshot ? (
                        <DynamicResultInput
                          test={test}
                          value={
                            test.formulaSnapshot
                              ? calculated?.value
                              : currentVals.value
                          }
                          optionIds={currentVals.optionIds}
                          allowPartial={allowPartial}
                          onValue={(value) =>
                            updateFieldValue(rowKey, "value", value)
                          }
                          onOptions={(ids) =>
                            updateFieldValue(rowKey, "optionIds", ids)
                          }
                        />
                      ) : test.testType === "document" ||
                        test.inputType === "multiline" ? (
                        <textarea
                          name={rowKey}
                          data-report-item-id={test.reportItemId}
                          aria-label={test.name + " result"}
                          value={currentVals.value}
                          rows={3}
                          onChange={(e) =>
                            updateFieldValue(rowKey, "value", e.target.value)
                          }
                          placeholder="Enter narrative findings..."
                          style={{
                            width: "100%",
                            fontSize: "12px",
                            padding: "6px",
                          }}
                          required={!allowPartial && !test.optional}
                        />
                      ) : options.length ? (
                        <select
                          name={rowKey}
                          data-report-item-id={test.reportItemId}
                          aria-label={test.name + " result"}
                          value={currentVals.value}
                          onChange={(e) =>
                            updateFieldValue(rowKey, "value", e.target.value)
                          }
                          required={!allowPartial && !test.optional}
                        >
                          <option value="">Select result</option>
                          {currentVals.value &&
                            !options.includes(currentVals.value) && (
                              <option value={currentVals.value}>
                                {currentVals.value}
                              </option>
                            )}
                          {options.map((option) => (
                            <option key={option}>{option}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          name={rowKey}
                          data-report-item-id={test.reportItemId}
                          aria-label={test.name + " result"}
                          value={currentVals.value}
                          onChange={(e) =>
                            updateFieldValue(rowKey, "value", e.target.value)
                          }
                          placeholder="Enter result"
                          required={!allowPartial && !test.optional}
                        />
                      )}
                    </div>
                    <FormulaStatus
                      test={test}
                      calculation={calculated?.calculation}
                      onReviewSpecimen={() => {
                        setSpecimenRow(test.reportItemId);
                        const details = document.getElementById(
                          "calculation-specimen-details",
                        );
                        details?.scrollIntoView({ block: "nearest" });
                      }}
                    />
                    {test.formulaSnapshot?.definition &&
                      ["administrator", "pathologist"].includes(
                        currentUser?.role,
                      ) && (
                        <details className="mt-1 text-xs">
                          <summary>Manual override</summary>
                          <input
                            aria-label="Override value"
                            value={currentVals.override?.value || ""}
                            onChange={(event) =>
                              updateFieldValue(rowKey, "override", {
                                ...currentVals.override,
                                value: event.target.value,
                              })
                            }
                          />
                          <input
                            aria-label="Override reason"
                            placeholder="Reason (required)"
                            minLength={5}
                            required={Boolean(currentVals.override?.value)}
                            value={currentVals.override?.reason || ""}
                            onChange={(event) =>
                              updateFieldValue(rowKey, "override", {
                                ...currentVals.override,
                                reason: event.target.value,
                              })
                            }
                          />
                        </details>
                      )}
                  </td>
                  <td>
                    <input
                      name={`${rowKey}-unit`}
                      value={test.unit || ""}
                      placeholder="Unit"
                      disabled
                      title="Unit is configured in test catalogue"
                    />
                  </td>
                  <td>
                    <input
                      name={`${rowKey}-range`}
                      value={referenceRange}
                      placeholder="Reference range"
                      disabled
                      title="Reference range is configured in test catalogue"
                    />
                  </td>
                  <td>
                    <input
                      name={`${rowKey}-remark`}
                      value={currentVals.remark}
                      onChange={(e) =>
                        updateFieldValue(rowKey, "remark", e.target.value)
                      }
                      placeholder="Optional remark"
                    />
                  </td>
                </tr>
              );
              });
            })()}
          </tbody>
        </table>
      </div>

      <footer
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "16px",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "12px",
              fontWeight: 750,
              color: "#334b72",
            }}
          >
            Reported on:{" "}
            <input
              name="reportedOn"
              defaultValue={report.reportedOn || date()}
              style={{
                width: "110px",
                padding: "6px 8px",
                borderRadius: "6px",
                border: "1px solid #c7d3e8",
              }}
            />
          </label>
          <p style={{ margin: 0 }}>
            Verify observations, units, reference ranges and remarks before
            finalising.
          </p>
        </div>
        <div className="result-finalise-actions">
          {canFinalize && (
            <label className="text-sm">
              {/* Import formula JSON */}
              {/* <input
                type="file"
                accept=".json,application/json"
                disabled={savingDraft || !draftVersion}
                onChange={importFormulas}
                className="ml-2"
              /> */}
            </label>
          )}
          {importSummary && <p role="status">{importSummary}</p>}
          {draftError && <p role="alert">{draftError}</p>}
          {draftMessage && <p role="status">{draftMessage}</p>}
          {canLoadApprovedFormulas &&
            report.tests.some(
              (row) =>
                (row.formulaSnapshot ||
                  row.resultConfig?.control === "calculated") &&
                !String(row.value ?? "").trim(),
            ) && (
              <button
                type="button"
                disabled={savingDraft}
                onClick={() => applyApprovedFormulas(true)}
              >
                Refresh approved formulas on blank rows
              </button>
            )}
          <button type="button" disabled={savingDraft} onClick={saveDraft}>
            Save draft
          </button>
          {canFinalize && (
            <>
              <label className={`partial-report-toggle${allowPartial ? " is-enabled" : ""}`}>
                <input
                  type="checkbox"
                  checked={allowPartial}
                  onChange={(event) => setAllowPartial(event.target.checked)}
                  aria-describedby="partial-report-help"
                />
                <span className="partial-report-switch" aria-hidden="true" />
                <span>Allow partial report</span>
              </label>
              <span id="partial-report-help" className="sr-only">
                Only entered results will appear. Blank and automatically calculated results will be omitted.
              </span>
              <button type="submit" disabled={savingDraft}>
                Finalise report
              </button>
            </>
          )}
        </div>
      </footer>
    </form>
  );
}
