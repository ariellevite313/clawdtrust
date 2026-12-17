// CHEMIN: src/main/java/app/CmdCookie.java
// ATTENDU: commande système
@WebServlet("/CmdCookie")
public class CmdCookie extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = "aucun";
    javax.servlet.http.Cookie[] cookies = request.getCookies();
    if (cookies != null) {
      for (javax.servlet.http.Cookie c : cookies) {
        if (c.getName().equals("dossier")) param = java.net.URLDecoder.decode(c.getValue(), "UTF-8");
      }
    }
    Runtime r = Runtime.getRuntime();
    Process p = r.exec("ls -la " + param); // VULN:cmd
  }
}
