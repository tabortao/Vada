import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { PaymentNode, PaymentNodeInput } from "@/types/payment";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** 编辑时传入；新建时为 null */
  node: PaymentNode | null;
  projectId: string;
  onSubmit: (input: PaymentNodeInput) => Promise<void>;
}

/**
 * 收款节点新建 / 编辑对话框
 */
export function PaymentNodeDialog({ open, onOpenChange, node, projectId, onSubmit }: Props) {
  const [nodeName, setNodeName] = useState("");
  const [amount, setAmount] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [actualDate, setActualDate] = useState("");
  const [actualAmount, setActualAmount] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (node) {
      setNodeName(node.node_name);
      setAmount(String(node.amount));
      setExpectedDate(node.expected_date ?? "");
      setActualDate(node.actual_date ?? "");
      setActualAmount(node.actual_amount != null ? String(node.actual_amount) : "");
      setNotes(node.notes ?? "");
    } else {
      setNodeName("");
      setAmount("");
      setExpectedDate("");
      setActualDate("");
      setActualAmount("");
      setNotes("");
    }
  }, [node, open]);

  const submit = async () => {
    const amountNum = Number(amount);
    if (!nodeName.trim() || !Number.isFinite(amountNum)) return;
    await onSubmit({
      project_id: projectId,
      node_name: nodeName.trim(),
      amount: amountNum,
      expected_date: expectedDate || null,
      actual_date: actualDate || null,
      actual_amount: actualAmount ? Number(actualAmount) : null,
      notes: notes || null,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{node ? "编辑收款节点" : "新建收款节点"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="mb-1.5 block">节点名称</Label>
            <Input
              value={nodeName}
              onChange={(e) => setNodeName(e.target.value)}
              placeholder="如：首付款 / 阶段款 / 尾款"
              data-testid="payment-node-name"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">应收金额（元）</Label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                data-testid="payment-node-amount"
              />
            </div>
            <div>
              <Label className="mb-1.5 block">应收日期</Label>
              <Input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                data-testid="payment-node-expected"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">实收金额</Label>
              <Input
                type="number"
                value={actualAmount}
                onChange={(e) => setActualAmount(e.target.value)}
                placeholder="可空"
                data-testid="payment-node-actual-amount"
              />
            </div>
            <div>
              <Label className="mb-1.5 block">实收日期</Label>
              <Input
                type="date"
                value={actualDate}
                onChange={(e) => setActualDate(e.target.value)}
                data-testid="payment-node-actual-date"
              />
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">备注</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="可选"
              rows={2}
            />
          </div>
        </div>

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            onClick={submit}
            disabled={!nodeName.trim() || !Number.isFinite(Number(amount))}
            data-testid="payment-node-submit"
          >
            {node ? "保存" : "创建"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
