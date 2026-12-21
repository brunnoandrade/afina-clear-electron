interface Window {
  afina: {
    invoke(channel: string, ...args: any[]): Promise<any>
    track(id: number, channel: string, args: any[]): Promise<any>
    onProgress(listener: (message: any) => void): void
  }
}
