// Type-check the built declarations on TS 5 and 6, then the installed tarball in
// the isolated PCF project. Neither check should depend on ambient Node types.
import type { TransformerFactory, SourceFile } from 'typescript'
import transformer, { type IPluginConfig } from 'pcf-reloader-transformer'
import { UpdateBuilder } from 'pcf-reloader-transformer/dist/injected'
import { StandardControl } from 'pcf-reloader-transformer/dist/injected/controls/standardControl'
import { ReactControl } from 'pcf-reloader-transformer/dist/injected/controls/reactControl'
import { SocketIOConnection } from 'pcf-reloader-transformer/dist/injected/connect/socketio'
import { WebSocketConnection } from 'pcf-reloader-transformer/dist/injected/connect/websocket'

const options: IPluginConfig = { enabled: true }
export const factory: TransformerFactory<SourceFile> = transformer(options)
UpdateBuilder('StandardText', () => new StandardControl('StandardText', new WebSocketConnection('ws://localhost'), null, false))
UpdateBuilder('VirtualText', () => new ReactControl('VirtualText', new SocketIOConnection('http://localhost'), null, true))
