import { useState } from "react";
import { Button, Stack } from "@mui/material";
import type { PrintJob } from "../api/printJobsApi";
import { fetchPrintJobPdf, requeuePrintJob } from "../api/printJobsApi";

type PrintJobRowActionsProps = {
  job: PrintJob;
  onMessage: (message: { type: "success" | "error"; text: string }) => void;
  onJobsChanged: () => Promise<void> | void;
};

function canRequeue(status: string): boolean {
  return ["failed", "leased", "cancelled", "queued"].includes(status);
}

function PrintJobRowActions({ job, onMessage, onJobsChanged }: PrintJobRowActionsProps) {
  const [printing, setPrinting] = useState(false);
  const [openingPdf, setOpeningPdf] = useState(false);

  const handlePrint = async () => {
    setPrinting(true);
    try {
      const requeued = await requeuePrintJob(job.id);
      onMessage({
        type: "success",
        text: `Print job #${requeued.id} requeued for ${requeued.printer_name || "station printer"}.`,
      });
      await onJobsChanged();
    } catch (error: unknown) {
      onMessage({
        type: "error",
        text: error instanceof Error ? error.message : `Failed to requeue print job #${job.id}.`,
      });
    } finally {
      setPrinting(false);
    }
  };

  const handlePdf = async () => {
    setOpeningPdf(true);
    try {
      const blob = await fetchPrintJobPdf(job.id);
      const objectUrl = URL.createObjectURL(blob);
      const opened = window.open(objectUrl, "_blank", "noopener,noreferrer");
      onMessage({
        type: opened ? "success" : "error",
        text: opened
          ? `Opened PDF for print job #${job.id}.`
          : `PDF for print job #${job.id} was generated, but the browser blocked the new tab.`,
      });
    } catch (error: unknown) {
      onMessage({
        type: "error",
        text: error instanceof Error ? error.message : `Failed to open PDF for print job #${job.id}.`,
      });
    } finally {
      setOpeningPdf(false);
    }
  };

  return (
    <Stack direction="row" spacing={1}>
      <Button
        size="small"
        variant="contained"
        onClick={() => void handlePrint()}
        disabled={printing || !canRequeue(job.status)}
      >
        {printing ? "..." : "PRINT"}
      </Button>
      <Button size="small" variant="outlined" onClick={() => void handlePdf()} disabled={openingPdf}>
        {openingPdf ? "..." : "PDF"}
      </Button>
    </Stack>
  );
}

export default PrintJobRowActions;
