import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  EditOutlined,
  MoreOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { Button, Input, Modal, message, Progress, Tag } from 'antd';
import dayjs from 'dayjs';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  APP_INFO,
  type AppStep,
  INITIAL_APP_STEPS,
  type SignRecord,
} from './data';

type SignKind = 'leader' | 'member' | 'notifier' | 'executor';

type SignTarget = {
  kind: SignKind;
  title: string;
  defaultPerson: string;
  stepKey?: string;
};

export default function AppSign() {
  const [leader, setLeader] = useState<SignRecord | null>(null);
  const [members, setMembers] = useState<SignRecord[]>([]);
  const [notifiers, setNotifiers] = useState<SignRecord[]>([]);
  const [steps, setSteps] = useState<AppStep[]>(() =>
    structuredClone(INITIAL_APP_STEPS),
  );
  const [target, setTarget] = useState<SignTarget | null>(null);
  const [person, setPerson] = useState('');
  const [hasInk, setHasInk] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1f2937';
    setHasInk(false);
  };

  useEffect(() => {
    if (!target) return;
    const timer = window.setTimeout(initCanvas, 80);
    return () => window.clearTimeout(timer);
  }, [target]);

  const pointOf = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointOf(event);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    drawingRef.current = true;
    setHasInk(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = event.currentTarget.getContext('2d');
    if (!ctx) return;
    const point = pointOf(event);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  };

  const openSign = (
    kind: SignKind,
    title: string,
    defaultPerson: string,
    stepKey?: string,
  ) => {
    setTarget({ kind, title, defaultPerson, stepKey });
    setPerson(defaultPerson);
    setHasInk(false);
  };

  const confirmSign = () => {
    if (!target) return;
    if (!person.trim()) {
      message.warning('请输入签字人姓名');
      return;
    }
    if (!hasInk || !canvasRef.current) {
      message.warning('请先在签名区手写签名');
      return;
    }
    const record: SignRecord = {
      person: person.trim(),
      time: dayjs().format('YYYY-MM-DD HH:mm'),
      image: canvasRef.current.toDataURL('image/png'),
    };
    const current = target;
    if (current.kind === 'leader') {
      setLeader(record);
    } else if (current.kind === 'member') {
      setMembers((prev) =>
        prev.some((item) => item.person === record.person)
          ? prev
          : [...prev, record],
      );
    } else if (current.kind === 'notifier') {
      setNotifiers((prev) =>
        prev.some((item) => item.person === record.person)
          ? prev
          : [...prev, record],
      );
    } else if (current.kind === 'executor' && current.stepKey) {
      setSteps((prev) =>
        prev.map((step) =>
          step.key === current.stepKey ? { ...step, executor: record } : step,
        ),
      );
    }
    setTarget(null);
    message.success(`${current.title}成功`);
  };

  const doneCount =
    (leader ? 1 : 0) +
    (members.length ? 1 : 0) +
    (notifiers.length ? 1 : 0) +
    steps.filter((step) => step.executor).length;
  const total = 3 + steps.length;
  const percent = Math.round((doneCount / total) * 100);

  const submit = () => {
    if (!leader) {
      message.warning('分析组长请签字');
      return;
    }
    if (!members.length) {
      message.warning('成员请签字');
      return;
    }
    if (!notifiers.length) {
      message.warning('告知确认请签字');
      return;
    }
    const missingIndex = steps.findIndex((step) => !step.executor);
    if (missingIndex >= 0) {
      message.warning(`请添加作业步骤第${missingIndex + 1}条的执行人签字`);
      return;
    }
    Modal.success({
      title: '提交成功',
      content: `JSA ${APP_INFO.code} 已完成逐项签字（原型演示，不会写入后端）。`,
    });
  };

  const reset = () => {
    setLeader(null);
    setMembers([]);
    setNotifiers([]);
    setSteps(structuredClone(INITIAL_APP_STEPS));
    message.success('已重置 APP 端演示数据');
  };

  const renderSigner = (
    label: string,
    records: SignRecord[],
    kind: 'leader' | 'member' | 'notifier',
    defaultPerson: string,
  ) => (
    <div className="jsa-app-signer">
      <div className="jsa-app-signer-label">
        <span>
          {label}
          <i className="jsa-app-required">*</i>
        </span>
      </div>
      <div className="jsa-app-signer-body">
        <div className="jsa-app-signer-records">
          {records.length ? (
            records.map((record) => (
              <span
                className="jsa-app-sign-chip"
                key={record.person}
                title={`${record.time} 签字`}
              >
                <CheckCircleFilled />
                {record.person}
              </span>
            ))
          ) : (
            <span className="jsa-app-unsigned">未签字</span>
          )}
        </div>
        <Button
          size="small"
          type="link"
          className="jsa-app-sign-btn"
          onClick={() => openSign(kind, `${label}签字`, defaultPerson)}
        >
          {records.length && kind === 'leader' ? '重签' : '签字'}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="jsa-app-layout">
      <aside className="jsa-app-guide">
        <h3>APP 端 · JSA 逐项签字</h3>
        <p>
          复刻 HSE 手持端 JSA
          页面：分析组长、成员、告知确认分别签字，作业步骤内由执行人逐项签字。
        </p>
        <ul>
          <li>分析组长仅允许一人签字，重签会覆盖原签字</li>
          <li>成员与告知确认支持多人签字</li>
          <li>每个作业步骤都必须完成执行人签字</li>
          <li>提交时按“组长 → 成员 → 告知 → 逐项执行人”顺序校验</li>
        </ul>
        <Button icon={<ReloadOutlined />} onClick={reset}>
          重置演示
        </Button>
        <div className="jsa-app-progress-card">
          <div>
            <span>签字进度</span>
            <strong>
              {doneCount}/{total}
            </strong>
          </div>
          <Progress percent={percent} size="small" showInfo={false} />
        </div>
      </aside>

      <div className="jsa-phone">
        <div className="jsa-phone-notch" />
        <div className="jsa-phone-status">
          <span>9:41</span>
          <span>5G · 100%</span>
        </div>
        <div className="jsa-app-header">
          <ArrowLeftOutlined />
          <span>JSA逐项签字</span>
          <MoreOutlined />
        </div>

        <div className="jsa-app-scroll">
          <div className="jsa-app-info">
            <div className="jsa-app-code">
              <span>JSA编号</span>
              <strong>{APP_INFO.code}</strong>
            </div>
            <div className="jsa-app-name">{APP_INFO.workName}</div>
            <div className="jsa-app-meta">{APP_INFO.area}</div>
            <div className="jsa-app-meta">分析日期 {APP_INFO.analysisTime}</div>
          </div>

          <div className="jsa-app-card">
            {renderSigner('分析组长', leader ? [leader] : [], 'leader', '张伟')}
            <div className="jsa-app-divider" />
            {renderSigner('成员', members, 'member', '李强')}
            <div className="jsa-app-divider" />
            {renderSigner('告知确认', notifiers, 'notifier', '赵敏')}
          </div>

          <div className="jsa-app-section">
            <span>作业步骤</span>
            <span>{steps.length} 项</span>
          </div>

          {steps.map((step, index) => (
            <div className="jsa-app-step" key={step.key}>
              <div className="jsa-app-step-head">
                <span className="jsa-app-step-num">{index + 1}</span>
                <span className="jsa-app-step-name">{step.name}</span>
                {step.executor ? (
                  <Tag color="success">已签</Tag>
                ) : (
                  <Tag>待签</Tag>
                )}
              </div>

              <div className="jsa-app-block">
                <div className="jsa-app-block-title">危害因素</div>
                {step.hazards.map((hazard) => (
                  <div className="jsa-app-hazard" key={hazard}>
                    {hazard}
                  </div>
                ))}
              </div>

              <div className="jsa-app-block">
                <div className="jsa-app-block-title">风险控制措施</div>
                {step.measures.map((measure) => (
                  <div className="jsa-app-measure" key={measure}>
                    {measure}
                  </div>
                ))}
              </div>

              <div className="jsa-app-executor">
                <div className="jsa-app-executor-main">
                  <span className="jsa-app-block-title">执行人</span>
                  {step.executor ? (
                    <span className="jsa-app-sign-chip">
                      <CheckCircleFilled />
                      {step.executor.person} · {step.executor.time.slice(5)}
                    </span>
                  ) : (
                    <span className="jsa-app-unsigned">未签字</span>
                  )}
                </div>
                <Button
                  size="small"
                  type="primary"
                  ghost
                  icon={<EditOutlined />}
                  onClick={() =>
                    openSign(
                      'executor',
                      `步骤${index + 1}执行人签字`,
                      '陈刚',
                      step.key,
                    )
                  }
                >
                  {step.executor ? '重签' : '签字'}
                </Button>
              </div>
            </div>
          ))}
          <div className="jsa-app-pad" />
        </div>

        <div className="jsa-app-footer">
          <Button onClick={() => message.success('已暂存（原型演示）')}>
            暂 存
          </Button>
          <Button type="primary" onClick={submit}>
            提 交
          </Button>
        </div>
      </div>

      <Modal
        open={Boolean(target)}
        title={target?.title}
        okText="确认签字"
        cancelText="取消"
        width={460}
        onOk={confirmSign}
        onCancel={() => setTarget(null)}
      >
        <div className="jsa-sign-person">
          <span>签字人</span>
          <Input
            value={person}
            placeholder="请输入签字人姓名"
            onChange={(event) => setPerson(event.target.value)}
          />
        </div>
        <div className="jsa-canvas-wrap">
          <canvas
            ref={canvasRef}
            className="jsa-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          {!hasInk && <span className="jsa-canvas-hint">请在此处手写签名</span>}
        </div>
        <div className="jsa-canvas-actions">
          <Button size="small" onClick={initCanvas}>
            清除重签
          </Button>
          <span>签名仅用于原型演示，不会上传</span>
        </div>
      </Modal>
    </div>
  );
}
