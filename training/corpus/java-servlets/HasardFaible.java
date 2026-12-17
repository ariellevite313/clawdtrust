// CHEMIN: src/main/java/app/HasardFaible.java
// ATTENDU: Hasard prévisible utilisé pour un secret
@WebServlet("/HasardFaible")
public class HasardFaible extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    double valeur = new java.util.Random().nextDouble(); // VULN:crypto
    String rememberMeKey = Double.toString(valeur).substring(2);
    response.addCookie(cookieSecurise("rememberMe", rememberMeKey));
  }
}
