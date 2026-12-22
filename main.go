package main

import (
 "embed"
 "flag"
 "fmt"
 "io/fs"
 "log"
 "net"
 "net/http"
 "os"
 "os/exec"
 "runtime"
 "time"
)

//go:embed web/*
var assets embed.FS
func main() {
 noBrowser := flag.Bool("no-browser", false, "do not open browser")
 version := flag.Bool("version", false, "print version")
 flag.Parse()
 if *version { fmt.Println("RouteForge 0.1.0"); return }
 files, err := fs.Sub(assets, "web")
 if err != nil { log.Fatal(err) }
 ln, err := net.Listen("tcp4","127.0.0.1:0")
 if err != nil { log.Fatal(err) }
 addr:=ln.Addr().String()
 url:="http://"+addr
 handler := http.FileServer(http.FS(files))
 srv:= &http.Server{ReadHeaderTimeout:5*time.Second,IdleTimeout:30*time.Second,MaxHeaderBytes:8192,Handler:http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){
  if r.Host!=addr {http.Error(w,"Forbidden",http.StatusForbidden);return}
  if r.Method!="GET"&&r.Method!="HEAD" {http.Error(w,"Method not allowed",http.StatusMethodNotAllowed);return}
  w.Header().Set("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  w.Header().Set("X-Content-Type-Options","nosniff")
  w.Header().Set("Referrer-Policy","no-referrer")
  handler.ServeHTTP(w,r)
 })}
 fmt.Printf("RouteForge 0.1.0 — %s\nClose this terminal or press Ctrl+C to exit.\n",url)
 if !*noBrowser {
  var cmd *exec.Cmd
  switch runtime.GOOS {
  case "windows":cmd=exec.Command("rundll32","url.dll,FileProtocolHandler",url)
  case "linux":cmd=exec.Command("xdg-open",url)
  case "darwin":cmd=exec.Command("open",url)
  }
  if cmd!=nil {if err:=cmd.Start();err!=nil {fmt.Fprintln(os.Stderr,"Open the address in your browser:",url)}else {go cmd.Wait()}}
 }
 if err=srv.Serve(ln);err!=nil&&err!=http.ErrServerClosed {log.Fatal(err)}
}
