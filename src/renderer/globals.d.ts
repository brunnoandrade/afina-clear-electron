interface Window {
  afina: { invoke(channel: string, ...args: any[]): Promise<any> }
}
