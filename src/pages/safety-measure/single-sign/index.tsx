import { SafetyCertificateOutlined } from '@ant-design/icons';
import { useLocation } from '@umijs/max';
import { Alert, Button, Card, Flex, Result, Space, Typography } from 'antd';
import { useRef, useState } from 'react';
import { discardDrafts } from '../handling/data';
import { finishSigning, openSigning, type Signing } from '../handling/signing';
import { Frame, go, loadDemo, saveDemo, useScene } from '../shared';
import { demoTicket, maker, writeTicket } from '../ticket';
import {
  recognitionKey,
  retryBatchKey,
  type SingleState,
  states,
  submissionRefused,
} from './data';

function sampleFlow(scene: SingleState) {
  const ticket = demoTicket('ready');
  discardDrafts();
  writeTicket(ticket);
  const measure = ticket.measures[1];
  const flow = openSigning(ticket, measure.group, maker, {
    id: measure.id,
    item: 0,
  });
  if (scene === '签字成功') finishSigning(flow);
  return flow;
}

export default function PersonRecognition() {
  const [scene, setScene] = useScene(states);
  const exporting =
    new URLSearchParams(useLocation().search).get('export') === '1';
  const [flow, setFlow] = useState<Signing>(
    () => loadDemo<Signing | null>(recognitionKey, null) ?? sampleFlow(scene),
  );
  const [retry, setRetry] = useState<Signing>();
  const [problems, setProblems] = useState<string[]>([]);
  const remaining = flow.keys.length;
  const submitted = useRef(false);

  function simulateRecognition() {
    if (submitted.current) return;
    submitted.current = true;
    const result = finishSigning(flow);
    setRetry(result.retry);
    setProblems(result.retry?.problems ?? []);
    setScene(result.retry ? '签署被拒' : '签字成功');
    saveDemo(recognitionKey, null);
  }
  function back() {
    saveDemo(recognitionKey, null);
    saveDemo(retryBatchKey, flow.mode === 'batch' && retry ? retry : null);
    go('handling', { from: 'recognition', group: flow.group });
  }
  function changeScene(value: SingleState) {
    const example = sampleFlow(value);
    submitted.current = false;
    setFlow(example);
    setRetry(undefined);
    setProblems([]);
    saveDemo(recognitionKey, null);
    setScene(value);
  }
  return (
    <Frame page="P10" states={states} scene={scene} onScene={changeScene}>
      <Card title="平台人员识别">
        {scene === '人员识别' ? (
          <Flex vertical gap="middle" align="center">
            <SafetyCertificateOutlined
              style={{ fontSize: 42, color: '#1677ff' }}
            />
            <Typography.Title level={4}>人员识别</Typography.Title>
            <Typography.Text>请完成平台人员识别</Typography.Text>
            <Typography.Text type="secondary">
              {flow.label} · {remaining} 项待签
            </Typography.Text>
            <Space>
              <Button onClick={back}>取消</Button>
              {!exporting && (
                <>
                  <Button onClick={() => setScene('识别失败')}>
                    模拟识别失败
                  </Button>
                  <Button
                    type="primary"
                    disabled={!remaining}
                    onClick={simulateRecognition}
                  >
                    模拟识别通过
                  </Button>
                </>
              )}
            </Space>
          </Flex>
        ) : scene === '识别失败' ? (
          <Result
            status="warning"
            title="人员识别失败"
            subTitle="请重新识别后签字。"
            extra={
              <Space>
                <Button onClick={back}>返回办理区</Button>
                <Button type="primary" onClick={() => setScene('人员识别')}>
                  重新识别
                </Button>
              </Space>
            }
          />
        ) : scene === '签署被拒' ? (
          <Result
            status="error"
            title="签署被拒"
            subTitle={
              <Alert
                type="error"
                showIcon
                title={submissionRefused(
                  problems.length ? problems : ['请核对签字资格及当前措施状态'],
                )}
              />
            }
            extra={
              <Button type="primary" onClick={back}>
                返回办理区
              </Button>
            }
          />
        ) : (
          <Result
            status="success"
            title="签字成功"
            subTitle={`已记录 ${remaining} 项签字`}
            extra={
              <Button type="primary" onClick={back}>
                返回办理区
              </Button>
            }
          />
        )}
      </Card>
    </Frame>
  );
}
